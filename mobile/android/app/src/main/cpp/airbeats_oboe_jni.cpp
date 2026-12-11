#include <jni.h>
#include "AirBeatsOboeEngine.h"

namespace {
AirBeatsOboeEngine gEngine;
}

extern "C" {

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeLoadPcm(
    JNIEnv* env,
    jobject,
    jshortArray pcmArray,
    jint sampleRate,
    jint channels) {
  if (!pcmArray) return JNI_FALSE;
  const jsize len = env->GetArrayLength(pcmArray);
  jshort* elements = env->GetShortArrayElements(pcmArray, nullptr);
  if (!elements) return JNI_FALSE;

  const bool ok = gEngine.loadPcm(
      reinterpret_cast<const int16_t*>(elements),
      static_cast<int32_t>(len),
      static_cast<int32_t>(sampleRate),
      static_cast<int32_t>(channels));

  env->ReleaseShortArrayElements(pcmArray, elements, JNI_ABORT);
  return ok ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativePrewarm(JNIEnv*, jobject) {
  return gEngine.prewarm() ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeScheduleStart(
    JNIEnv*,
    jobject,
    jlong targetMonoNs,
    jdouble startPosMs) {
  return gEngine.scheduleStartAtMonoNs(
      static_cast<int64_t>(targetMonoNs),
      static_cast<double>(startPosMs)) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativePause(JNIEnv*, jobject) {
  return gEngine.pause() ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeStop(JNIEnv*, jobject) {
  return gEngine.stop() ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeSeekMs(JNIEnv*, jobject, jdouble posMs) {
  return gEngine.seekToMs(static_cast<double>(posMs)) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeSetRate(JNIEnv*, jobject, jdouble rate) {
  return gEngine.setPlaybackRate(static_cast<double>(rate)) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jdoubleArray JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeGetTelemetry(JNIEnv* env, jobject) {
  double vals[11] = {0.0};
  gEngine.getTelemetry(vals);
  jdoubleArray arr = env->NewDoubleArray(11);
  if (arr) {
    env->SetDoubleArrayRegion(arr, 0, 11, vals);
  }
  return arr;
}

JNIEXPORT jlong JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeGetMonotonicNs(JNIEnv*, jobject) {
  return static_cast<jlong>(AirBeatsOboeEngine::getMonotonicNs());
}

JNIEXPORT void JNICALL
Java_com_airbeats_mobile_AirBeatsOboeBridge_nativeRelease(JNIEnv*, jobject) {
  gEngine.release();
}

} // extern "C"
