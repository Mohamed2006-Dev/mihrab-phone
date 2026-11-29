(() => {
  'use strict';
  // Nabra on the phone: exposes the same API as desktop main process
  // (getNabraStatus, chatWithNabra, assistant settings), hardened with:
  //  - local:    Nabra 0.8B bundled in the APK, run by llama.cpp through the native MihrabLlm plugin;
  //  - external: OpenAI-compatible providers over HTTPS-only native MihrabAssistantVault
  //              (AndroidKeyStore AES-256-GCM for persistent keys, volatile native memory for session keys,
  //               per-provider & per-origin isolation, redirect blocking, and private-IP SSRF protection).
  const api = window.mihrabApi, Cap = window.Capacitor;
  if (!api || !Cap) return;
  const Llm = Cap.Plugins?.MihrabLlm, Prefs = Cap.Plugins?.Preferences, Vault = Cap.Plugins?.MihrabAssistantVault;
  const STORE = 'mihrab.assistant.providers';
  const MAX_KEY_LEN = 8192, MAX_PAYLOAD_LEN = 512000, MAX_MSG_LEN = 16000;

  // ---------- local model: prompt format and output grammar of its training ----------
  const SMALL_SYSTEM = 'Nabra, Mihrab app. One JSON: action rewrite|clarify|explain|repair|reply|refuse|tool_call; text; code (repair); tool+args (tool_call). Tools: read_editor, read_wird, tajweed, prayer_times, app_guide. Languages: ar, en, fr, id.';
  // Qwen3.5 chat template with thinking disabled: earlier assistant turns carry no <think>, the new one opens empty.
  const chatml = messages => messages.map(m => '<|im_start|>' + m.role + '\n' + m.content + '<|im_end|>\n').join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n';
  // the exact output shapes of the training data (key order included)
  const GRAMMAR = String.raw`root ::= "{" ws "\"action\":" ws ( plain | repair | tool ) ws "}"
plain ::= "\"" ( "rewrite" | "clarify" | "explain" | "reply" | "refuse" ) "\"," ws "\"text\":" ws str
repair ::= "\"repair\"," ws "\"text\":" ws str "," ws "\"code\":" ws str
tool ::= "\"tool_call\"," ws "\"text\":" ws "\"\"," ws "\"tool\":" ws targs
targs ::= ( "\"read_editor\"" | "\"read_wird\"" | "\"prayer_times\"" ) "," ws "\"args\":" ws "{}" | "\"tajweed\"," ws "\"args\":" ws "{" ws "\"query\":" ws str ws "}" | "\"app_guide\"," ws "\"args\":" ws "{" ws "\"section\":" ws str ws "}"
str ::= "\"" ( [^"\\\x7F\x00-\x1F] | "\\" ( ["\\/bfnrt] | "u" [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] ) )* "\""
ws ::= [ \t\n]?`;
  let loading = null, lastTimings = null, localAvailable = false;
  async function refreshLocalAvailability() {
    if (!Llm?.status) { localAvailable = false; return; }
    try {
      const info = await Llm.status();
      localAvailable = Boolean(info?.available);
    } catch {
      localAvailable = false;
    }
  }
  async function ensureLoaded() {
    if (!Llm || !localAvailable) throw Error('MODEL_NOT_CONFIGURED');
    loading ??= Llm.load({}).catch(e => { loading = null; throw e; });
    return loading;
  }

  // ---------- trust (same rules as mihrab-desktop/src/assistant-trust.cjs) ----------
  const OFFICIAL_ORIGINS = {
    openai: 'https://api.openai.com',
    gemini: 'https://generativelanguage.googleapis.com',
    anthropic: 'https://api.anthropic.com',
    openrouter: 'https://openrouter.ai',
  };
  const ver = (a, b) => Number(a) + (b ? Number('0.' + b) : 0);
  function isTrustedGoogle(id) {
    const m = id.match(/^gemini-(\d+)(?:[.-](\d+))?-(flash(?:-lite)?|pro|ultra|nano)?/);
    if (!m) return false;
    const v = ver(m[1], m[2]);
    return v >= 4 || (v >= 3.5 && /^flash/.test(m[3] || ''));
  }
  function isTrustedOpenAI(id) {
    if (/^gpt-oss/.test(id)) return false;
    const m = id.match(/^(?:chat)?gpt-(\d+)(?:\.(\d+))?/);
    if (m) return ver(m[1], m[2]) >= 4;
    return /^o[1-9](?:-|$)/.test(id);
  }
  function isTrustedAnthropic(id) {
    if (!/^claude/.test(id)) return false;
    if (/^claude-fable/.test(id)) return true;
    const fam = (id.match(/(opus|sonnet|haiku)/) || [])[1];
    let v = null;
    let m = id.match(/^claude-(\d+)(?:[.-](\d))?(?:-|$)/); if (m) v = ver(m[1], m[2]);
    m = id.match(/^claude-(?:opus|sonnet|haiku)-(\d+)(?:-(\d))?(?:-|$)/); if (m) v = ver(m[1], m[2]);
    if (v === null) return false;
    if (v >= 5) return true;
    if (fam === 'haiku') return v >= 4.5;
    if (fam === 'opus') return v >= 4;
    return v >= 3.5;
  }
  function trustOf(providerId, model, endpoint) {
    const pid = String(providerId || '').trim().toLowerCase();
    if (pid === 'nabra') return 'local-trained';
    if (!Object.prototype.hasOwnProperty.call(OFFICIAL_ORIGINS, pid)) return 'restricted';
    if (endpoint) {
      try { if (new URL(String(endpoint)).origin !== OFFICIAL_ORIGINS[pid]) return 'restricted'; } catch { return 'restricted'; }
    }
    const raw = String(model || '').trim().toLowerCase();
    if (!raw) return 'restricted';
    if (pid === 'openai') return !raw.includes('/') && isTrustedOpenAI(raw.replace(/[_\s]+/g, '-')) ? 'trusted' : 'restricted';
    if (pid === 'gemini') {
      const clean = raw.replace(/^models\//, '');
      return !clean.includes('/') && isTrustedGoogle(clean.replace(/[_\s]+/g, '-')) ? 'trusted' : 'restricted';
    }
    if (pid === 'anthropic') return !raw.includes('/') && isTrustedAnthropic(raw.replace(/[_\s]+/g, '-')) ? 'trusted' : 'restricted';
    if (pid === 'openrouter') {
      const parts = raw.split('/');
      if (parts.length !== 2) return 'restricted';
      const vendor = parts[0], id = parts[1].split(':')[0].replace(/[_\s]+/g, '-');
      if (vendor === 'openai') return isTrustedOpenAI(id) ? 'trusted' : 'restricted';
      if (vendor === 'google') return isTrustedGoogle(id) ? 'trusted' : 'restricted';
      if (vendor === 'anthropic') return isTrustedAnthropic(id) ? 'trusted' : 'restricted';
      return 'restricted';
    }
    return 'restricted';
  }

  // ---------- providers and hardened credential isolation ----------
  const presets = [
    { id: 'nabra', kind: 'local', name: 'Nabra', endpoint: '' },
    { id: 'openai', kind: 'external', name: 'OpenAI', endpoint: 'https://api.openai.com/v1' },
    { id: 'openrouter', kind: 'external', name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1' },
    { id: 'gemini', kind: 'external', name: 'Gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai' },
    { id: 'groq', kind: 'external', name: 'Groq', endpoint: 'https://api.groq.com/openai/v1' },
    { id: 'deepseek', kind: 'external', name: 'DeepSeek', endpoint: 'https://api.deepseek.com/v1' },
    { id: 'custom', kind: 'external', name: 'OpenAI-compatible', endpoint: '' }];
  const preset = id => { const p = presets.find(p => p.id === id); if (!p) throw Error('UNKNOWN_PROVIDER'); return p; };

  // Volatile session fallback when running outside native Android (never persisted to disk).
  const fallbackSessionKeys = new Map(); // providerId -> { origin, apiKey }
  let vaultMeta = {}; // providerId -> { hasKey, keyHint, storage, origin }
  let data = { selected: 'nabra', profiles: {} }, abort = null;

  if (typeof window.addEventListener === 'function') {
    const wipeVolatile = () => fallbackSessionKeys.clear();
    window.addEventListener('pagehide', wipeVolatile);
    window.addEventListener('beforeunload', wipeVolatile);
  }

  async function refreshVaultMeta() {
    if (Vault?.listMeta) {
      try { vaultMeta = (await Vault.listMeta()) || {}; return; } catch {}
    }
    const next = {};
    for (const p of presets) {
      if (p.kind !== 'external') continue;
      const s = fallbackSessionKeys.get(p.id);
      next[p.id] = s
        ? { hasKey: true, keyHint: hint(s.apiKey), storage: 'session', origin: s.origin }
        : { hasKey: false, keyHint: '', storage: 'session', origin: '' };
    }
    vaultMeta = next;
  }

  const persist = () => {
    // Defense in depth: never serialize any raw `key` field into Capacitor Preferences.
    const cleanProfiles = {};
    for (const [id, row] of Object.entries(data.profiles || {})) {
      if (!row || typeof row !== 'object') continue;
      const { key: _stripped, ...rest } = row;
      cleanProfiles[id] = rest;
    }
    data.profiles = cleanProfiles;
    return Prefs?.set({ key: STORE, value: JSON.stringify(data) }).catch(() => {});
  };

  const ready = (async () => {
    try {
      const r = await Prefs?.get({ key: STORE });
      if (r?.value) {
        const parsed = JSON.parse(r.value);
        data = { selected: 'nabra', profiles: {}, ...parsed };
        // Scrub any legacy plaintext keys saved by earlier test builds immediately.
        let scrubbed = false;
        for (const row of Object.values(data.profiles || {})) {
          if (row && typeof row === 'object' && 'key' in row) {
            delete row.key;
            scrubbed = true;
          }
        }
        if (scrubbed) await persist();
      }
    } catch {}
    await refreshVaultMeta();
  })();

  const hint = k => !k ? '' : k.length > 8 ? k.slice(0, 3) + '••••••••' + k.slice(-3) : k.slice(0, 1) + '••••••••••••' + k.slice(-1);

  function isDisallowedHost(hostname) {
    const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '::1' || h === '0.0.0.0') return true;
    const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (m) {
      const [b0, b1] = [Number(m[1]), Number(m[2])];
      if (b0 === 0 || b0 === 10 || b0 === 127) return true;
      if (b0 === 169 && b1 === 254) return true;
      if (b0 === 172 && b1 >= 16 && b1 <= 31) return true;
      if (b0 === 192 && b1 === 168) return true;
      if (b0 === 100 && b1 >= 64 && b1 <= 127) return true;
    }
    if (/^(?:fc|fd|fe[89ab])[0-9a-f]{2}:/i.test(h)) return true;
    return false;
  }

  function endpointOf(value) {
    let url; try { url = new URL(value); } catch { throw Error('INVALID_ENDPOINT'); }
    if (url.protocol !== 'https:') throw Error('HTTPS_REQUIRED');
    if (url.username || url.password || url.search || url.hash) throw Error('INVALID_ENDPOINT');
    if (isDisallowedHost(url.hostname)) throw Error('PRIVATE_HOST_BLOCKED');
    return url.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  }

  function metaOf(id) {
    return vaultMeta[id] || { hasKey: false, keyHint: '', storage: 'session', origin: '' };
  }

  function candidate(input, allowEmptyModel = false, allowClearKey = false) {
    if (!input || typeof input !== 'object') throw Error('INVALID_SETTINGS');
    const p = preset(input.id); if (p.id === 'nabra') return { id: 'nabra' };
    const old = data.profiles[p.id] || {};
    const base = endpointOf(String(input.endpoint || old.endpoint || p.endpoint));
    const newOrigin = new URL(base).origin;
    const model = String(input.model || '').trim();
    if ((!model && !allowEmptyModel) || model.length > 200) throw Error('MODEL_REQUIRED');
    const storage = input.keyStorage || old.keyStorage || 'session';
    if (!['session', 'persistent'].includes(storage)) throw Error('INVALID_KEY_STORAGE');
    const provided = typeof input.apiKey === 'string' ? input.apiKey : '';
    if (provided.length > MAX_KEY_LEN) throw Error('INVALID_API_KEY');

    const savedMeta = metaOf(p.id);
    const hasSaved = !!savedMeta.hasKey;
    if (!input.clearKey && !provided && hasSaved) {
      const boundOrigin = savedMeta.origin || (old.endpoint ? new URL(old.endpoint).origin : '');
      if (boundOrigin && boundOrigin !== newOrigin) throw Error('REENTER_KEY_FOR_NEW_HOST');
    }
    if (!provided && !hasSaved && !(allowClearKey && input.clearKey)) throw Error('API_KEY_REQUIRED');
    return { id: p.id, endpoint: base, origin: newOrigin, model, keyStorage: storage, providedKey: input.clearKey ? '' : provided, hasSaved: !input.clearKey && hasSaved, clearKey: !!input.clearKey };
  }

  function get() {
    return {
      selected: data.selected,
      skipKeyChangeConfirmation: !!data.skipKeyChangeConfirmation,
      presets,
      profiles: Object.fromEntries(presets.map(p => {
        const r = data.profiles[p.id] || {}, m = metaOf(p.id);
        return [p.id, {
          endpoint: r.endpoint || p.endpoint,
          model: r.model || '',
          keyStorage: r.keyStorage || m.storage || 'session',
          hasKey: !!m.hasKey,
          keyHint: m.keyHint || '',
          modelPath: '',
          serverPath: '',
        }];
      })),
    };
  }

  async function save(input) {
    await ready;
    const c = candidate(input, false, true);
    if (c.id === 'nabra') {
      data.profiles.nabra = {};
      data.selected = 'nabra';
      await persist();
      return get();
    }
    if (c.clearKey) {
      if (Vault?.clearKey) await Vault.clearKey({ providerId: c.id });
      fallbackSessionKeys.delete(c.id);
    } else if (c.providedKey) {
      if (Vault?.setKey) {
        await Vault.setKey({ providerId: c.id, origin: c.origin, apiKey: c.providedKey, storage: c.keyStorage });
      } else {
        if (c.keyStorage === 'persistent') throw Error('ENCRYPTION_UNAVAILABLE');
        fallbackSessionKeys.set(c.id, { origin: c.origin, apiKey: c.providedKey });
      }
    } else if (c.hasSaved && c.keyStorage === 'persistent' && !Vault?.setKey) {
      throw Error('ENCRYPTION_UNAVAILABLE');
    }
    data.profiles[c.id] = { endpoint: c.endpoint, model: c.model, keyStorage: c.keyStorage };
    data.selected = c.id;
    await persist();
    await refreshVaultMeta();
    return get();
  }

  async function clearStoredKey(input) {
    await ready;
    const id = preset(input?.id).id;
    if (id !== 'nabra') {
      if (Vault?.clearKey) await Vault.clearKey({ providerId: id });
      fallbackSessionKeys.delete(id);
    }
    if (data.profiles[id]) delete data.profiles[id].key;
    if (input?.skipConfirmation === true) data.skipKeyChangeConfirmation = true;
    await persist();
    await refreshVaultMeta();
    return get();
  }

  function status() {
    const p = preset(data.selected);
    if (p.id === 'nabra') return { available: localAvailable, inDevelopment: !localAvailable, loaded: false, busy: false, diagnosticMode: false, providerId: 'nabra', providerLabel: 'نبرة', model: 'nabra', protocol: 'nabra-small', kind: 'local', trust: 'local-trained', timings: lastTimings };
    const r = data.profiles[p.id] || {}, m = metaOf(p.id);
    return { available: !!r.model && !!m.hasKey, diagnosticMode: false, providerId: p.id, providerLabel: p.name, model: r.model || '', external: true, kind: 'external', trust: trustOf(p.id, r.model, r.endpoint || p.endpoint) };
  }

  async function request(providerId, url, { method = 'GET', body = '', apiKey = '' } = {}) {
    if (typeof api.isNetworkAllowed === 'function' && !api.isNetworkAllowed('assistant')) {
      throw Error('NETWORK_DISABLED');
    }
    // Re-validate HTTPS & non-private host right before dispatch
    endpointOf(url);
    if (Vault?.request) {
      try {
        const res = await Vault.request({ providerId, url, method, body, apiKey });
        const st = Number(res?.status || 0);
        const bodyStr = String(res?.body || '');
        api.recordNetworkUsage?.('assistant', (typeof body === 'string' ? body.length : 0) + bodyStr.length);
        if (st < 200 || st >= 300) {
          const e = Error('PROVIDER_HTTP_' + st);
          e.body = bodyStr.slice(0, 4000);
          throw e;
        }
        return JSON.parse(bodyStr || '{}');
      } catch (e) {
        const msg = String(e?.code || e?.message || '');
        if (/^(PROVIDER_|INVALID_|HTTPS_REQUIRED|PRIVATE_HOST_BLOCKED|REENTER_KEY_FOR_NEW_HOST|API_KEY_REQUIRED|REDIRECT_BLOCKED|CANCELLED)/.test(msg)) {
          const err = Error(msg);
          if (e?.body) err.body = e.body;
          throw err;
        }
        throw Error('PROVIDER_CONNECTION_FAILED');
      }
    }
    // Non-native fallback (session-only volatile memory keys)
    const entry = fallbackSessionKeys.get(providerId);
    const reqOrigin = new URL(url).origin;
    let bearer = apiKey;
    if (!bearer) {
      if (!entry) throw Error('API_KEY_REQUIRED');
      if (entry.origin !== reqOrigin) throw Error('REENTER_KEY_FOR_NEW_HOST');
      bearer = entry.apiKey;
    }
    const headers = { Authorization: 'Bearer ' + bearer };
    if (method === 'POST') headers['Content-Type'] = 'application/json';
    const controller = new AbortController(); abort = controller;
    const timer = setTimeout(() => controller.abort(), 180000);
    try {
      const r = await fetch(url, { method, headers, body: method === 'POST' ? body : undefined, redirect: 'error', signal: controller.signal });
      if (!r.ok) { const e = Error('PROVIDER_HTTP_' + r.status); try { e.body = (await r.text()).slice(0, 4000); } catch {} throw e; }
      return await r.json();
    } catch (e) {
      if (e.name === 'AbortError') throw Error('CANCELLED');
      if (/^(PROVIDER_|INVALID_|HTTPS_REQUIRED|PRIVATE_HOST_BLOCKED|REENTER_KEY_FOR_NEW_HOST|API_KEY_REQUIRED|REDIRECT_BLOCKED)/.test(e.message)) throw e;
      throw Error('PROVIDER_CONNECTION_FAILED');
    } finally {
      clearTimeout(timer); if (abort === controller) abort = null;
    }
  }

  const generationOptions = (id, limit, model) => ({ ...(id === 'openai' ? { max_completion_tokens: limit } : { max_tokens: limit }), ...(id === 'deepseek' ? { thinking: { type: 'disabled' } } : {}), ...(id === 'openrouter' ? { usage: { include: true } } : {}), ...(/gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : {}) });

  async function test(input) {
    await ready; const c = candidate(input, true);
    if (c.id === 'nabra') { await ensureLoaded(); return { connected: true, modelFound: true, models: ['nabra-0.8b'] }; }
    const list = await request(c.id, c.endpoint + '/models', { method: 'GET', apiKey: c.providedKey });
    if (!Array.isArray(list?.data)) throw Error('INVALID_MODELS_RESPONSE');
    const ids = list.data.map(r => String(r.id).replace(/^models\//, ''));
    return { connected: true, modelFound: !c.model || ids.includes(c.model), models: ids.slice(0, 500) };
  }

  function extractJson(raw) {
    const text = raw.trim().replace(/^```(?:json)?\s*\n?/i, '').replace(/\s*```$/, '');
    try { return JSON.parse(text); } catch {}
    const start = text.indexOf('{'); if (start < 0) return null;
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < text.length; i++) { const ch = text[i];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { try { return JSON.parse(text.slice(start, i + 1).replace(/\u(?![0-9a-fA-F]{4})/g,'').replace(/,\s*([}\]])/g,'$1')); } catch { return null; } } } }
    return null;
  }

  let externalSystem = null;
  async function externalPrompt(payload, c) {
    externalSystem ??= await fetch('./nabra-external-system.txt').then(r => r.text()).catch(() => '');
    const tools = (window.createMihrabAssistantTools?.({}).list() || []).filter(t => !['get_privacy_links', 'get_app_links', 'propose_recitation_plan'].includes(t.name))
      .map(t => t.name + '(' + Object.keys(t.parameters || {}).join(',') + ')').join('; ');
    const trust = trustOf(c.id, c.model, c.endpoint);
    const extra = trust === 'trusted' ? '\nTRUSTED MODEL: you may express yourself freely and in depth. When the user discusses, asks why, compares (each vs all, reply vs between…), disagrees or wants to understand, give a complete explanation with reasons and small valid examples, as long as it needs to be. Stay short for greetings, plain code requests and questions outside the app (2-3 sentences, no code). TAJWEED PROTOCOL (every tajweed question, including comparisons and follow-ups): (1) BEFORE writing anything about tajweed, call lookup_tajweed for exactly the scope of the question: each rule it names ("madd tabii" and "madd badal" = two calls, one per turn), the quoted word or phrase, or the surah:ayah. (2) Wait for the results; never answer from memory, even partly, even if you are sure. (3) Then explain by REPHRASING the engine definitions more clearly without changing their meaning: what each rule is, its letters and length exactly as returned, and for a comparison the difference between the two returned definitions. (4) Use ONLY the examples the engine returned (its words and positions); never search for or invent another example of the same pattern. (5) If the engine returns nothing for a part, say so for that part instead of filling it in. (6) Questions about a WHOLE family (how many types of madd, which kinds of idgham, all noon/meem rules, "are there more?") need the family query, not single names: call lookup_tajweed with the family (e.g. "أنواع المدود", "أحكام النون الساكنة والتنوين", "أحكام الميم الساكنة"); it returns the complete list of that family in the engine. Then fetch any member you explain in detail. Never say a list is complete unless it came from a family query. (7) COUNTS (harakat): read them from the "length" field of each returned rule: a number = that many counts (2), "4|5" = 4 or 5, "2|4|6" = 2, 4 or 6 by the reading; null = the rule has no length (not a madd or timing rule): say so, never estimate one. Never say you cannot explain. The hard rules above still apply.'
      : '\nRESTRICTED MODE: state only facts returned by the tools in this conversation. Never explain tajweed, Quran, app features or language rules from your own knowledge: call the tool, and if it has no answer say you do not know. Never guess numbers, names or rules.';
    const system = externalSystem.trim() + '\nTools: ' + tools + '\nApp interface language (only if the user\'s language is unclear): ' + payload.language + extra;
    return { messages: [{ role: 'system', content: system }, ...payload.messages], runtimeContext: { assistantName: 'Nabra', providerId: c.id, model: c.model, executionMode: 'external', policyVersion: 'mihrab-external-lean-v1', trust } };
  }

  async function chat(payload) {
    await ready;
    if (!payload || !Array.isArray(payload.messages) || !payload.messages.length || payload.messages.length > 40 || JSON.stringify(payload).length > MAX_PAYLOAD_LEN) {
      throw Error('INVALID_REQUEST');
    }
    if (payload.messages.some(m => !m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || m.content.length > MAX_MSG_LEN)) {
      throw Error('INVALID_MESSAGE');
    }
    if (data.selected === 'nabra') {
      if (payload.protocol !== 'nabra-small') throw Error('INVALID_REQUEST');
      await ensureLoaded();
      const started = Date.now();
      const r = await Llm.complete({ prompt: chatml([{ role: 'system', content: SMALL_SYSTEM }, ...payload.messages]), grammar: GRAMMAR, maxTokens: 400 });
      lastTimings = { promptTokens: r.promptTokens, promptMs: r.promptMs, genTokens: r.genTokens, genMs: r.genMs, msPerToken: r.msPerToken };
      const raw = String(r.text || ''), answer = extractJson(raw);
      return { answer, rawResponse: raw, raw, formatError: answer ? undefined : 'INVALID_JSON', seconds: (Date.now() - started) / 1000, providerId: 'nabra', model: 'nabra-0.8b',
        runtimeContext: { assistantName: 'Nabra', providerId: 'nabra', model: 'nabra-0.8b', executionMode: 'nabra-small', device: true }, timings: lastTimings };
    }
    const c = candidate({ id: data.selected, ...data.profiles[data.selected] }), prepared = await externalPrompt(payload, c), started = Date.now();
    let r;
    const reqBody = JSON.stringify({ model: c.model, messages: prepared.messages, stream: false, ...generationOptions(c.id, Math.max(64, Math.min(2048, Number(payload.maxTokens) || 2048)), c.model) });
    try {
      r = await request(c.id, c.endpoint + '/chat/completions', { method: 'POST', body: reqBody });
    } catch (e) {
      let body = null; try { body = JSON.parse(e.body || ''); } catch {}
      const failed = body?.error?.code === 'tool_use_failed' && typeof body.error.failed_generation === 'string' ? body.error.failed_generation : null;
      if (!failed) throw e; r = { choices: [{ message: { content: failed } }], recoveredFrom: 'tool_use_failed' };
    }
    const msg = r.choices?.[0]?.message, content = msg?.content;
    let raw = typeof content === 'string' ? content : Array.isArray(content) ? content.map(v => v.text || '').join('') : null;
    // native tool calling: the call is in message.tool_calls and content is empty -> our own JSON contract
    const call = Array.isArray(msg?.tool_calls) ? msg.tool_calls.find(t => t?.function?.name) : null;
    if (!raw?.trim() && call) { let a = call.function.arguments ?? {}; if (typeof a === 'string') { try { a = JSON.parse(a || '{}'); } catch { a = {}; } }
      raw = JSON.stringify({ action: 'tool_call', name: call.function.name, arguments: a && typeof a === 'object' && !Array.isArray(a) ? a : {} }); }
    if (!raw?.trim()) throw Error(r.choices?.[0]?.finish_reason === 'length' ? 'PROVIDER_OUTPUT_LIMIT' : 'INVALID_PROVIDER_RESPONSE');
    let answer = extractJson(raw); if (!answer || typeof answer !== 'object' || Array.isArray(answer)) answer = { action: 'reply', message: raw };
    // a JSON fragment quoted inside a prose reply (e.g. `{}` while explaining blocks) is not the reply: keep the text
    if (!['action', 'command', 'tool', 'name', 'function', 'recipient_name', 'message', 'code'].some(k => k in answer)) answer = { action: 'reply', message: raw };
    if (!answer.action && ['compile', 'repair', 'reply', 'clarify', 'offer_alternative', 'tool_call'].includes(answer.command)) answer = { ...answer, action: answer.command };
    if (!answer.action && (answer.tool || answer.name || answer.function)) answer = { ...answer, action: 'tool_call' };
    if (!answer.action && typeof answer.recipient_name === 'string') answer = { action: 'tool_call', name: answer.recipient_name.replace(/^functions\./, ''), arguments: answer.parameters || answer.arguments || {} };
    return { answer, runtimeContext: prepared.runtimeContext, rawResponse: raw, seconds: (Date.now() - started) / 1000, providerId: c.id, model: c.model, contextUsage: { usage: r.usage || null, recoveredFrom: r.recoveredFrom || null, historyMessagesReceived: payload.messages.length } };
  }

  function cancel() {
    abort?.abort(); abort = null;
    Vault?.cancel?.().catch(() => {});
    Llm?.cancel?.().catch(() => {});
  }

  Object.assign(api, {
    getNabraStatus: async () => { await ready; await refreshLocalAvailability(); return status(); },
    chatWithNabra: chat, cancelNabra: async () => { cancel(); return { cancelled: true }; },
    getAssistantSettings: async () => { await ready; return get(); },
    saveAssistantSettings: save, testAssistantProvider: test, clearAssistantKey: clearStoredKey,
    chooseAssistantFile: async () => null,
    getAssistantAppGuide: api.getAssistantAppGuide || (() => fetch('./assistant-app-map.json').then(r => r.json())),
    nabraDeviceTimings: () => lastTimings,
  });
})();
