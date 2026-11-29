package com.mihrab.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;

/**
 * Isolated BYOK credential vault & HTTPS-only transport for Nabra on Android.
 * - Persistent keys: encrypted with AndroidKeyStore AES-256-GCM (bound to providerId + origin via AAD)
 *   in a private SharedPreferences file excluded from Android Cloud Backup and Device Transfer.
 * - Session keys: kept only in volatile process memory and wiped on destroy/exit.
 * - Plaintext keys never leave native code back to the WebView; HTTPS requests attach Bearer natively
 *   with redirects disabled and private/loopback SSRF targets blocked.
 */
@CapacitorPlugin(name = "MihrabAssistantVault")
public class MihrabAssistantVaultPlugin extends Plugin {
    static final String STORE = "mihrab.assistant.vault.v1";
    private static final String KEY_ALIAS = "mihrab.assistant.vault.v1";
    private static final int MAX_KEY_LEN = 8192;
    private static final int MAX_BODY_LEN = 512 * 1024;
    private static final int MAX_RESPONSE_LEN = 2 * 1024 * 1024;
    private static final Set<String> ALLOWED_PROVIDERS = new HashSet<>(
            Arrays.asList("openai", "openrouter", "gemini", "groq", "deepseek", "custom"));

    private static final class SessionEntry {
        final String origin;
        final String apiKey;
        SessionEntry(String origin, String apiKey) {
            this.origin = origin;
            this.apiKey = apiKey;
        }
    }

    private final ConcurrentHashMap<String, SessionEntry> sessionKeys = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final AtomicReference<HttpsURLConnection> activeConnection = new AtomicReference<>(null);

    @Override
    protected void handleOnDestroy() {
        sessionKeys.clear();
        HttpsURLConnection conn = activeConnection.getAndSet(null);
        if (conn != null) {
            try { conn.disconnect(); } catch (Exception ignored) { }
        }
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    private SecretKey vaultKey(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (!store.containsAlias(KEY_ALIAS)) {
            if (!create) return null;
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(
                    KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            generator.generateKey();
        }
        return (SecretKey) store.getKey(KEY_ALIAS, null);
    }

    private static String aadFor(String providerId, String origin) {
        return providerId + "|" + origin;
    }

    private String seal(String plaintext, String providerId, String origin) throws Exception {
        SecretKey key = vaultKey(true);
        if (key == null) throw new IllegalStateException("ENCRYPTION_UNAVAILABLE");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);
        cipher.updateAAD(aadFor(providerId, origin).getBytes(StandardCharsets.UTF_8));
        byte[] iv = cipher.getIV();
        byte[] ct = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
        ByteArrayOutputStream packed = new ByteArrayOutputStream(iv.length + ct.length);
        packed.write(iv);
        packed.write(ct);
        return Base64.encodeToString(packed.toByteArray(), Base64.NO_WRAP);
    }

    private String unseal(String encoded, String providerId, String origin) throws Exception {
        if (encoded == null || encoded.isEmpty()) return null;
        SecretKey key = vaultKey(false);
        if (key == null) return null;
        try {
            byte[] packed = Base64.decode(encoded, Base64.NO_WRAP);
            if (packed.length < 28) return null;
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, packed, 0, 12));
            cipher.updateAAD(aadFor(providerId, origin).getBytes(StandardCharsets.UTF_8));
            return new String(cipher.doFinal(packed, 12, packed.length - 12), StandardCharsets.UTF_8);
        } catch (AEADBadTagException | IllegalArgumentException unreadable) {
            return null;
        }
    }

    private static String keyHint(String k) {
        if (k == null || k.isEmpty()) return "";
        if (k.length() > 8) return k.substring(0, 3) + "••••••••" + k.substring(k.length() - 3);
        return k.substring(0, 1) + "••••••••••••" + k.substring(k.length() - 1);
    }

    private static String validateProvider(String providerId) {
        if (providerId == null || !ALLOWED_PROVIDERS.contains(providerId)) {
            throw new IllegalArgumentException("UNKNOWN_PROVIDER");
        }
        return providerId;
    }

    private static String normalizeOrigin(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) throw new IllegalArgumentException("INVALID_ENDPOINT");
        URI uri;
        try {
            uri = new URI(rawUrl.trim());
        } catch (Exception e) {
            throw new IllegalArgumentException("INVALID_ENDPOINT");
        }
        if (!"https".equalsIgnoreCase(uri.getScheme())) throw new IllegalArgumentException("HTTPS_REQUIRED");
        if (uri.getUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("INVALID_ENDPOINT");
        }
        String host = uri.getHost();
        if (host == null || host.isEmpty()) throw new IllegalArgumentException("INVALID_ENDPOINT");
        String lowerHost = host.toLowerCase(Locale.ROOT);
        if (isDisallowedHost(lowerHost)) throw new IllegalArgumentException("PRIVATE_HOST_BLOCKED");
        int port = uri.getPort();
        return "https://" + lowerHost + (port > 0 && port != 443 ? ":" + port : "");
    }

    private static boolean isDisallowedHost(String host) {
        String h = host.startsWith("[") && host.endsWith("]") ? host.substring(1, host.length() - 1) : host;
        if ("localhost".equals(h) || h.endsWith(".localhost") || h.endsWith(".local") || "::1".equals(h) || "0.0.0.0".equals(h)) {
            return true;
        }
        if (h.matches("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}")) {
            String[] parts = h.split("\\.");
            int b0 = Integer.parseInt(parts[0]);
            int b1 = Integer.parseInt(parts[1]);
            if (b0 == 0 || b0 == 10 || b0 == 127) return true;
            if (b0 == 169 && b1 == 254) return true;
            if (b0 == 172 && b1 >= 16 && b1 <= 31) return true;
            if (b0 == 192 && b1 == 168) return true;
            if (b0 == 100 && b1 >= 64 && b1 <= 127) return true;
        }
        return false;
    }

    private static void verifyResolvedAddressesPublic(String host) throws Exception {
        InetAddress[] addrs = InetAddress.getAllByName(host);
        if (addrs == null || addrs.length == 0) throw new IllegalArgumentException("PROVIDER_CONNECTION_FAILED");
        for (InetAddress addr : addrs) {
            if (addr.isAnyLocalAddress()
                    || addr.isLoopbackAddress()
                    || addr.isLinkLocalAddress()
                    || addr.isSiteLocalAddress()
                    || addr.isMulticastAddress()) {
                throw new IllegalArgumentException("PRIVATE_HOST_BLOCKED");
            }
            byte[] b = addr.getAddress();
            if (b.length == 4) {
                int b0 = b[0] & 0xFF, b1 = b[1] & 0xFF;
                if (b0 == 100 && b1 >= 64 && b1 <= 127) throw new IllegalArgumentException("PRIVATE_HOST_BLOCKED");
            } else if (b.length == 16) {
                int b0 = b[0] & 0xFF;
                if ((b0 & 0xFE) == 0xFC) throw new IllegalArgumentException("PRIVATE_HOST_BLOCKED"); // fc00::/7 ULA
            }
        }
    }

    private String resolveStoredKey(String providerId, String expectedOrigin) throws Exception {
        SessionEntry sess = sessionKeys.get(providerId);
        if (sess != null) {
            if (!sess.origin.equals(expectedOrigin)) throw new IllegalArgumentException("REENTER_KEY_FOR_NEW_HOST");
            return sess.apiKey;
        }
        SharedPreferences p = prefs();
        String savedOrigin = p.getString("origin." + providerId, null);
        String sealed = p.getString("sealed." + providerId, null);
        if (sealed == null || savedOrigin == null) return null;
        if (!savedOrigin.equals(expectedOrigin)) throw new IllegalArgumentException("REENTER_KEY_FOR_NEW_HOST");
        String unsealed = unseal(sealed, providerId, savedOrigin);
        if (unsealed == null) {
            p.edit().remove("sealed." + providerId).remove("origin." + providerId).remove("hint." + providerId).apply();
            return null;
        }
        return unsealed;
    }

    @PluginMethod
    public void setKey(PluginCall call) {
        try {
            String providerId = validateProvider(call.getString("providerId"));
            String origin = normalizeOrigin(call.getString("origin"));
            String storage = call.getString("storage", "session");
            if (!"session".equals(storage) && !"persistent".equals(storage)) {
                call.reject("INVALID_KEY_STORAGE", "INVALID_KEY_STORAGE");
                return;
            }
            String apiKey = call.getString("apiKey", "");
            if (apiKey == null || apiKey.isEmpty() || apiKey.length() > MAX_KEY_LEN) {
                call.reject("API_KEY_REQUIRED", "API_KEY_REQUIRED");
                return;
            }
            SharedPreferences.Editor ed = prefs().edit();
            if ("persistent".equals(storage)) {
                String sealed = seal(apiKey, providerId, origin);
                sessionKeys.remove(providerId);
                ed.putString("sealed." + providerId, sealed);
                ed.putString("origin." + providerId, origin);
                ed.putString("hint." + providerId, keyHint(apiKey));
                if (!ed.commit()) throw new IllegalStateException("ENCRYPTION_UNAVAILABLE");
            } else {
                sessionKeys.put(providerId, new SessionEntry(origin, apiKey));
                ed.remove("sealed." + providerId).remove("origin." + providerId).remove("hint." + providerId).apply();
            }
            JSObject out = new JSObject();
            out.put("hasKey", true);
            out.put("keyHint", keyHint(apiKey));
            out.put("storage", storage);
            out.put("origin", origin);
            call.resolve(out);
        } catch (IllegalArgumentException e) {
            call.reject(e.getMessage(), e.getMessage());
        } catch (Exception e) {
            call.reject("ENCRYPTION_UNAVAILABLE", "ENCRYPTION_UNAVAILABLE", e);
        }
    }

    @PluginMethod
    public void listMeta(PluginCall call) {
        JSObject out = new JSObject();
        SharedPreferences p = prefs();
        for (String id : ALLOWED_PROVIDERS) {
            JSObject row = new JSObject();
            SessionEntry sess = sessionKeys.get(id);
            if (sess != null) {
                row.put("hasKey", true);
                row.put("keyHint", keyHint(sess.apiKey));
                row.put("storage", "session");
                row.put("origin", sess.origin);
            } else if (p.contains("sealed." + id) && p.contains("origin." + id)) {
                row.put("hasKey", true);
                row.put("keyHint", p.getString("hint." + id, "••••••••"));
                row.put("storage", "persistent");
                row.put("origin", p.getString("origin." + id, ""));
            } else {
                row.put("hasKey", false);
                row.put("keyHint", "");
                row.put("storage", "session");
                row.put("origin", "");
            }
            out.put(id, row);
        }
        call.resolve(out);
    }

    @PluginMethod
    public void clearKey(PluginCall call) {
        try {
            String providerId = validateProvider(call.getString("providerId"));
            sessionKeys.remove(providerId);
            prefs().edit()
                    .remove("sealed." + providerId)
                    .remove("origin." + providerId)
                    .remove("hint." + providerId)
                    .commit();
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage(), e.getMessage());
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        HttpsURLConnection conn = activeConnection.getAndSet(null);
        if (conn != null) {
            executor.execute(() -> {
                try { conn.disconnect(); } catch (Exception ignored) { }
            });
        }
        call.resolve();
    }

    @PluginMethod
    public void request(PluginCall call) {
        executor.execute(() -> {
            HttpsURLConnection conn = null;
            try {
                String providerId = validateProvider(call.getString("providerId"));
                String rawUrl = call.getString("url", "");
                String method = call.getString("method", "GET");
                if (!"GET".equals(method) && !"POST".equals(method)) {
                    call.reject("INVALID_REQUEST", "INVALID_REQUEST");
                    return;
                }
                String origin = normalizeOrigin(rawUrl);
                URL url = new URL(rawUrl.trim());
                verifyResolvedAddressesPublic(url.getHost());

                String ephemeralKey = call.getString("apiKey", "");
                if (ephemeralKey != null && ephemeralKey.length() > MAX_KEY_LEN) {
                    call.reject("INVALID_API_KEY", "INVALID_API_KEY");
                    return;
                }
                String bearer = (ephemeralKey != null && !ephemeralKey.isEmpty())
                        ? ephemeralKey
                        : resolveStoredKey(providerId, origin);
                if (bearer == null || bearer.isEmpty()) {
                    call.reject("API_KEY_REQUIRED", "API_KEY_REQUIRED");
                    return;
                }

                conn = (HttpsURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(180000);
                conn.setRequestMethod(method);
                conn.setRequestProperty("Authorization", "Bearer " + bearer);
                conn.setRequestProperty("Accept", "application/json");
                activeConnection.set(conn);

                if ("POST".equals(method)) {
                    String body = call.getString("body", "");
                    if (body == null || body.length() > MAX_BODY_LEN) {
                        call.reject("INVALID_REQUEST", "INVALID_REQUEST");
                        return;
                    }
                    byte[] payload = body.getBytes(StandardCharsets.UTF_8);
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    conn.setFixedLengthStreamingMode(payload.length);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                    }
                }

                int status = conn.getResponseCode();
                if (status >= 300 && status < 400) {
                    call.reject("REDIRECT_BLOCKED", "REDIRECT_BLOCKED");
                    return;
                }
                InputStream is = (status >= 200 && status < 400) ? conn.getInputStream() : conn.getErrorStream();
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                if (is != null) {
                    try (InputStream stream = is) {
                        byte[] chunk = new byte[8192];
                        int n, total = 0;
                        while ((n = stream.read(chunk)) > 0) {
                            int take = Math.min(n, MAX_RESPONSE_LEN - total);
                            if (take > 0) {
                                buf.write(chunk, 0, take);
                                total += take;
                            }
                            if (total >= MAX_RESPONSE_LEN) break;
                        }
                    }
                }
                JSObject res = new JSObject();
                res.put("status", status);
                res.put("body", buf.toString("UTF-8"));
                call.resolve(res);
            } catch (IllegalArgumentException e) {
                call.reject(e.getMessage(), e.getMessage());
            } catch (Exception e) {
                call.reject("PROVIDER_CONNECTION_FAILED", "PROVIDER_CONNECTION_FAILED");
            } finally {
                if (conn != null) {
                    activeConnection.compareAndSet(conn, null);
                    try { conn.disconnect(); } catch (Exception ignored) { }
                }
            }
        });
    }
}
