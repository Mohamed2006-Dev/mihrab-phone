package com.mihrab.mobile;

import android.content.res.AssetManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Nabra on-device model (speed test build). The GGUF ships inside the APK (assets/models/nabra.gguf, stored
 * uncompressed); on first use it is copied to the app's private files so llama.cpp can map it.
 */
@CapacitorPlugin(name = "MihrabLlm")
public class MihrabLlmPlugin extends Plugin {
    private static final boolean NATIVE_AVAILABLE;
    static {
        boolean ok = false;
        try {
            System.loadLibrary("nabra_llm");
            ok = true;
        } catch (UnsatisfiedLinkError ignored) {
            ok = false;
        }
        NATIVE_AVAILABLE = ok;
    }
    private static native String nativeLoad(String path, int nCtx, int nThreads);
    private static native String nativeComplete(String prompt, String grammar, int maxTokens);
    private static native void nativeCancel();

    private static final String ASSET = "models/nabra.gguf";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile boolean loaded = false;
    private volatile String loadInfo = null;

    private boolean bundled() {
        if (!NATIVE_AVAILABLE) return false;
        try (InputStream in = getContext().getAssets().open(ASSET)) { return true; } catch (Exception e) { return false; }
    }

    private File modelFile() throws Exception {
        File out = new File(getContext().getFilesDir(), "nabra.gguf");
        AssetManager assets = getContext().getAssets();
        long size = -1;
        try { size = assets.openFd(ASSET).getLength(); } catch (Exception ignored) { }
        if (out.exists() && (size < 0 || out.length() == size)) return out;
        File tmp = new File(getContext().getFilesDir(), "nabra.gguf.part");
        try (InputStream in = assets.open(ASSET); OutputStream os = new FileOutputStream(tmp)) {
            byte[] buf = new byte[1 << 20]; int n;
            while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
        }
        if (!tmp.renameTo(out)) throw new Exception("COPY_FAILED");
        return out;
    }

    private static int defaultThreads() {
        int cores = Runtime.getRuntime().availableProcessors();
        return Math.max(2, Math.min(4, cores));   // the big cores; more threads usually slow small models down
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", bundled());
        r.put("loaded", loaded);
        r.put("cores", Runtime.getRuntime().availableProcessors());
        if (loadInfo != null) r.put("load", loadInfo);
        call.resolve(r);
    }

    @PluginMethod
    public void load(PluginCall call) {
        if (!NATIVE_AVAILABLE) { call.reject("NATIVE_UNAVAILABLE"); return; }
        final int threads = call.getInt("threads", defaultThreads());
        final int ctx = call.getInt("contextSize", 2048);
        worker.execute(() -> {
            try {
                long t0 = System.currentTimeMillis();
                File f = modelFile();
                long copyMs = System.currentTimeMillis() - t0;
                JSObject r = new JSObject(nativeLoad(f.getAbsolutePath(), ctx, threads));
                r.put("copyMs", copyMs);
                loaded = r.optBoolean("ok", false);
                loadInfo = r.toString();
                if (loaded) call.resolve(r); else call.reject(r.optString("error", "MODEL_LOAD_FAILED"));
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @PluginMethod
    public void complete(PluginCall call) {
        if (!NATIVE_AVAILABLE) { call.reject("NATIVE_UNAVAILABLE"); return; }
        final String prompt = call.getString("prompt", "");
        final String grammar = call.getString("grammar", "");
        final int maxTokens = call.getInt("maxTokens", 400);
        worker.execute(() -> {
            try {
                if (!loaded) {
                    File f = modelFile();
                    JSObject l = new JSObject(nativeLoad(f.getAbsolutePath(), 2048, defaultThreads()));
                    loaded = l.optBoolean("ok", false); loadInfo = l.toString();
                    if (!loaded) { call.reject(l.optString("error", "MODEL_LOAD_FAILED")); return; }
                }
                JSObject r = new JSObject(nativeComplete(prompt, grammar, maxTokens));
                if (r.optBoolean("ok", false)) call.resolve(r); else call.reject(r.optString("error", "COMPLETE_FAILED"));
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) { if (NATIVE_AVAILABLE) nativeCancel(); call.resolve(); }
}
