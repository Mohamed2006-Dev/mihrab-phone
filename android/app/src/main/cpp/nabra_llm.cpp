// Nabra on-device model: a thin JNI wrapper around llama.cpp for MihrabLlmPlugin (speed test build).
// One model, one context; greedy decoding constrained by a GBNF grammar; the prompt arrives already formatted.
#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>
#include <chrono>
#include <mutex>
#include <atomic>
#include "llama.h"

#define TAG "NabraLlm"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)

static llama_model *g_model = nullptr;
static llama_context *g_ctx = nullptr;
static std::mutex g_lock;
static std::atomic<bool> g_cancel{false};

static std::string jstr(JNIEnv *env, jstring s) {
    if (!s) return "";
    const char *c = env->GetStringUTFChars(s, nullptr);
    std::string out(c);
    env->ReleaseStringUTFChars(s, c);
    return out;
}

static std::string json_escape(const std::string &s) {
    std::string o;
    for (unsigned char c : s) {
        switch (c) {
            case '"': o += "\\\""; break;
            case '\\': o += "\\\\"; break;
            case '\n': o += "\\n"; break;
            case '\r': o += "\\r"; break;
            case '\t': o += "\\t"; break;
            default:
                if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
                else o += (char) c;
        }
    }
    return o;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_mihrab_mobile_MihrabLlmPlugin_nativeLoad(JNIEnv *env, jclass, jstring jpath, jint nCtx, jint nThreads) {
    std::lock_guard<std::mutex> guard(g_lock);
    auto t0 = std::chrono::steady_clock::now();
    if (g_ctx) { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
    llama_backend_init();
    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    std::string path = jstr(env, jpath);
    g_model = llama_model_load_from_file(path.c_str(), mp);
    if (!g_model) return env->NewStringUTF("{\"ok\":false,\"error\":\"MODEL_LOAD_FAILED\"}");
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = nCtx; cp.n_batch = 512; cp.n_threads = nThreads; cp.n_threads_batch = nThreads;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) return env->NewStringUTF("{\"ok\":false,\"error\":\"CONTEXT_FAILED\"}");
    double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    LOGI("model loaded in %.0f ms, threads %d", ms, nThreads);
    std::string r = "{\"ok\":true,\"loadMs\":" + std::to_string((long) ms) + ",\"threads\":" + std::to_string(nThreads) + "}";
    return env->NewStringUTF(r.c_str());
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_mihrab_mobile_MihrabLlmPlugin_nativeComplete(JNIEnv *env, jclass, jstring jprompt, jstring jgrammar, jint maxTokens) {
    std::lock_guard<std::mutex> guard(g_lock);
    if (!g_ctx) return env->NewStringUTF("{\"ok\":false,\"error\":\"NOT_LOADED\"}");
    g_cancel = false;
    const llama_vocab *vocab = llama_model_get_vocab(g_model);
    std::string prompt = jstr(env, jprompt), grammar = jstr(env, jgrammar);
    // each request is independent (as in training): start from an empty context
    llama_memory_clear(llama_get_memory(g_ctx), true);
    int n = -llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), nullptr, 0, false, true);
    if (n <= 0 || n > (int) llama_n_ctx(g_ctx))
        return env->NewStringUTF("{\"ok\":false,\"error\":\"TOKENIZE_FAILED\"}");
    std::vector<llama_token> toks(n);
    if (llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), toks.data(), n, false, true) < 0)
        return env->NewStringUTF("{\"ok\":false,\"error\":\"TOKENIZE_FAILED\"}");
    if ((int) toks.size() + maxTokens > (int) llama_n_ctx(g_ctx))
        return env->NewStringUTF("{\"ok\":false,\"error\":\"CONTEXT_TOO_LONG\"}");

    llama_sampler *smpl = llama_sampler_chain_init(llama_sampler_chain_default_params());
    if (!grammar.empty()) {
        llama_sampler *g = llama_sampler_init_grammar(vocab, grammar.c_str(), "root");
        if (!g) { llama_sampler_free(smpl); return env->NewStringUTF("{\"ok\":false,\"error\":\"GRAMMAR_INVALID\"}"); }
        llama_sampler_chain_add(smpl, g);
    }
    llama_sampler_chain_add(smpl, llama_sampler_init_greedy());

    auto t0 = std::chrono::steady_clock::now();
    // prompt in chunks of n_batch
    const int nb = 512;
    for (size_t i = 0; i < toks.size(); i += nb) {
        int len = (int) std::min((size_t) nb, toks.size() - i);
        if (llama_decode(g_ctx, llama_batch_get_one(toks.data() + i, len)) != 0) {
            llama_sampler_free(smpl); return env->NewStringUTF("{\"ok\":false,\"error\":\"DECODE_FAILED\"}");
        }
    }
    auto t1 = std::chrono::steady_clock::now();
    std::string out; int gen = 0;
    for (; gen < maxTokens && !g_cancel; gen++) {
        llama_token t = llama_sampler_sample(smpl, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, t)) break;
        char buf[256]; int k = llama_token_to_piece(vocab, t, buf, sizeof buf, 0, false);
        if (k > 0) out.append(buf, k);
        if (llama_decode(g_ctx, llama_batch_get_one(&t, 1)) != 0) break;
    }
    auto t2 = std::chrono::steady_clock::now();
    llama_sampler_free(smpl);
    double promptMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    double genMs = std::chrono::duration<double, std::milli>(t2 - t1).count();
    char stats[256];
    snprintf(stats, sizeof stats, ",\"promptTokens\":%d,\"promptMs\":%.0f,\"genTokens\":%d,\"genMs\":%.0f,\"msPerToken\":%.1f,\"cancelled\":%s}",
             (int) toks.size(), promptMs, gen, genMs, gen ? genMs / gen : 0.0, g_cancel ? "true" : "false");
    std::string r = "{\"ok\":true,\"text\":\"" + json_escape(out) + "\"" + stats;
    return env->NewStringUTF(r.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_com_mihrab_mobile_MihrabLlmPlugin_nativeCancel(JNIEnv *, jclass) { g_cancel = true; }
