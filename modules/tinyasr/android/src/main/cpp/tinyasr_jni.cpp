#include <jni.h>
#include <string>
#include <cstring>
#include "tinyasr.h"

namespace {

std::string text(JNIEnv *env, jstring value) {
  const char *chars = env->GetStringUTFChars(value, nullptr);
  std::string out(chars ? chars : "");
  if (chars) env->ReleaseStringUTFChars(value, chars);
  return out;
}

void fail(JNIEnv *env, const char *message) {
  env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), message);
}

jbyteArray bytes(JNIEnv *env, const char *value) {
  const jsize length = value ? static_cast<jsize>(std::strlen(value)) : 0;
  jbyteArray out = env->NewByteArray(length);
  if (out && length) env->SetByteArrayRegion(out, 0, length, reinterpret_cast<const jbyte *>(value));
  return out;
}

tinyasr_models *models(jlong handle) {
  return reinterpret_cast<tinyasr_models *>(handle);
}

tinyasr_session *session(jlong handle) {
  return reinterpret_cast<tinyasr_session *>(handle);
}

}

extern "C" {

JNIEXPORT jint JNICALL Java_com_internyay_tinyasr_TinyAsr_version(JNIEnv *, jclass) {
  return static_cast<jint>(tinyasr_version());
}

JNIEXPORT jlong JNICALL Java_com_internyay_tinyasr_TinyAsr_load(JNIEnv *env, jclass, jstring asr, jstring vad, jint threads) {
  char error[512] = {0};
  tinyasr_models *loaded = tinyasr_load_file(text(env, asr).c_str(), text(env, vad).c_str(), error, sizeof error);
  if (!loaded) {
    fail(env, error);
    return 0;
  }
  tinyasr_set_threads(loaded, static_cast<uint32_t>(threads));
  return reinterpret_cast<jlong>(loaded);
}

JNIEXPORT void JNICALL Java_com_internyay_tinyasr_TinyAsr_unload(JNIEnv *, jclass, jlong handle) {
  tinyasr_free(models(handle));
}

JNIEXPORT jlong JNICALL Java_com_internyay_tinyasr_TinyAsr_open(JNIEnv *env, jclass, jlong handle, jstring language) {
  char error[512] = {0};
  tinyasr_session *opened = tinyasr_session_new(models(handle), text(env, language).c_str(), nullptr, 0, 0, error, sizeof error);
  if (!opened) {
    fail(env, error);
    return 0;
  }
  return reinterpret_cast<jlong>(opened);
}

JNIEXPORT jbyteArray JNICALL Java_com_internyay_tinyasr_TinyAsr_push(JNIEnv *env, jclass, jlong handle, jfloatArray audio, jint count) {
  jfloat *samples = env->GetFloatArrayElements(audio, nullptr);
  if (!samples) return nullptr;
  const char *events = tinyasr_session_push(session(handle), samples, static_cast<size_t>(count));
  jbyteArray out = bytes(env, events);
  env->ReleaseFloatArrayElements(audio, samples, JNI_ABORT);
  return out;
}

JNIEXPORT jbyteArray JNICALL Java_com_internyay_tinyasr_TinyAsr_finish(JNIEnv *env, jclass, jlong handle) {
  return bytes(env, tinyasr_session_finish(session(handle)));
}

JNIEXPORT void JNICALL Java_com_internyay_tinyasr_TinyAsr_close(JNIEnv *, jclass, jlong handle) {
  tinyasr_session_free(session(handle));
}

}
