package com.airbeats.mobile

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.Build
import java.io.File
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

object AirBeatsOboeBridge {
  private const val MAX_PCM_SAMPLES = 90_000_000 // ~180 MB (~16 min @ 48kHz stereo I16)

  @Volatile
  var nativeLoaded: Boolean = false
    private set

  init {
    try {
      System.loadLibrary("airbeatsoboe")
      nativeLoaded = true
    } catch (_: Throwable) {
      nativeLoaded = false
    }
  }

  external fun nativeLoadPcm(pcmArray: ShortArray, sampleRate: Int, channels: Int): Boolean
  external fun nativePrewarm(): Boolean
  external fun nativeScheduleStart(targetMonoNs: Long, startPosMs: Double): Boolean
  external fun nativePause(): Boolean
  external fun nativeStop(): Boolean
  external fun nativeSeekMs(posMs: Double): Boolean
  external fun nativeSetRate(rate: Double): Boolean
  external fun nativeGetTelemetry(): DoubleArray
  external fun nativeGetMonotonicNs(): Long
  external fun nativeRelease()

  fun getMonotonicNs(): Long {
    return if (nativeLoaded) {
      nativeGetMonotonicNs()
    } else {
      System.nanoTime()
    }
  }

  fun mapApiName(code: Int): String {
    return when (code) {
      1 -> "OBOE_AAUDIO_LOW_LATENCY"
      2 -> "OBOE_OPENSLES_LOW_LATENCY"
      else -> "EXPO_AV_FALLBACK"
    }
  }

  data class OutputLatencyInfo(
    val route: String,
    val estimatedMs: Double,
    val hardwareMeasured: Boolean
  )

  fun estimateOutputLatency(context: Context): OutputLatencyInfo {
    var route = "SPEAKER"
    var framesPerBuffer = 256
    var sampleRate = 48000

    try {
      val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      if (am != null) {
        am.getProperty(AudioManager.PROPERTY_OUTPUT_FRAMES_PER_BUFFER)?.toIntOrNull()?.let {
          if (it in 32..4096) framesPerBuffer = it
        }
        am.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)?.toIntOrNull()?.let {
          if (it in 8000..192000) sampleRate = it
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
          val devices = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
          val hasBt = devices.any {
            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
              (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && it.type == AudioDeviceInfo.TYPE_BLE_HEADSET) ||
              it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
          }
          val hasWired = devices.any {
            it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
              it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
              it.type == AudioDeviceInfo.TYPE_USB_HEADSET
          }
          route = when {
            hasBt -> "BLUETOOTH"
            hasWired -> "WIRED"
            else -> "SPEAKER"
          }
        }
      }
    } catch (_: Exception) {
    }

    // If Oboe stream is currently active, trust live getTimestamp() for wired/speaker routes
    if (nativeLoaded && route != "BLUETOOTH") {
      val tele = nativeGetTelemetry()
      if (tele.size >= 6 && tele[0] > 0.5 && tele[3] in 4.0..350.0) {
        return OutputLatencyInfo(route = route, estimatedMs = tele[3], hardwareMeasured = true)
      }
    }

    val burstMs = (framesPerBuffer.toDouble() * 2.0 / sampleRate.toDouble()) * 1000.0
    val baselineMs = when (route) {
      "BLUETOOTH" -> 145.0
      "WIRED" -> burstMs + 10.0
      else -> burstMs + 18.0
    }
    return OutputLatencyInfo(route = route, estimatedMs = baselineMs, hardwareMeasured = false)
  }

  data class DecodedAudio(
    val pcm: ShortArray,
    val sampleRate: Int,
    val channels: Int
  )

  fun decodeLocalFileToPcm(rawPathOrUri: String, cacheRoot: File): DecodedAudio {
    if (!nativeLoaded) {
      throw IllegalStateException("Native Oboe audio library not loaded.")
    }

    val cleanPath = if (rawPathOrUri.startsWith("file://")) {
      rawPathOrUri.removePrefix("file://")
    } else {
      rawPathOrUri
    }
    val file = File(cleanPath)
    val canonicalFile = file.canonicalPath
    val canonicalCache = cacheRoot.canonicalPath
    if (!file.exists() || !file.isFile || !canonicalFile.startsWith(canonicalCache)) {
      throw IllegalArgumentException("Audio file must exist inside app cache directory.")
    }

    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      extractor.setDataSource(canonicalFile)
      var audioTrackIdx = -1
      var trackFormat: MediaFormat? = null
      for (i in 0 until extractor.trackCount) {
        val fmt = extractor.getTrackFormat(i)
        val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
        if (mime.startsWith("audio/")) {
          audioTrackIdx = i
          trackFormat = fmt
          break
        }
      }
      if (audioTrackIdx < 0 || trackFormat == null) {
        throw IllegalStateException("No audio track found in cached file.")
      }

      extractor.selectTrack(audioTrackIdx)
      val mime = trackFormat.getString(MediaFormat.KEY_MIME)!!
      var sampleRate = trackFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var channels = min(2, trackFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT))
      var isFloatPcm = false

      codec = MediaCodec.createDecoderByType(mime)
      codec.configure(trackFormat, null, null, 0)
      codec.start()

      val chunks = ArrayList<ShortArray>(256)
      var totalShorts = 0
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false

      while (!outputDone) {
        if (!inputDone) {
          val inIdx = codec.dequeueInputBuffer(10_000L)
          if (inIdx >= 0) {
            val inBuf = codec.getInputBuffer(inIdx)
            if (inBuf != null) {
              val readBytes = extractor.readSampleData(inBuf, 0)
              if (readBytes < 0) {
                codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                inputDone = true
              } else {
                codec.queueInputBuffer(inIdx, 0, readBytes, extractor.sampleTime, 0)
                extractor.advance()
              }
            }
          }
        }

        val outIdx = codec.dequeueOutputBuffer(info, 10_000L)
        if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val outFmt = codec.outputFormat
          if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
            sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          }
          if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
            channels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          }
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
            outFmt.containsKey(MediaFormat.KEY_PCM_ENCODING)
          ) {
            isFloatPcm = outFmt.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
          }
        } else if (outIdx >= 0) {
          val outBuf = codec.getOutputBuffer(outIdx)
          if (outBuf != null && info.size > 0) {
            outBuf.position(info.offset)
            outBuf.limit(info.offset + info.size)
            val ordered = outBuf.slice().order(ByteOrder.LITTLE_ENDIAN)

            val chunk: ShortArray
            if (isFloatPcm) {
              val fb = ordered.asFloatBuffer()
              val rawCount = fb.remaining()
              val stepCh = channels.coerceAtLeast(1)
              if (stepCh > 2) {
                val frameCount = rawCount / stepCh
                chunk = ShortArray(frameCount * 2)
                val tmp = FloatArray(rawCount)
                fb.get(tmp)
                for (f in 0 until frameCount) {
                  chunk[f * 2] = (tmp[f * stepCh].coerceIn(-1f, 1f) * 32767f).roundToInt().toShort()
                  chunk[f * 2 + 1] = (tmp[f * stepCh + 1].coerceIn(-1f, 1f) * 32767f).roundToInt().toShort()
                }
              } else {
                chunk = ShortArray(rawCount)
                for (k in 0 until rawCount) {
                  chunk[k] = (fb.get().coerceIn(-1f, 1f) * 32767f).roundToInt().toShort()
                }
              }
            } else {
              val sb = ordered.asShortBuffer()
              val rawCount = sb.remaining()
              val stepCh = channels.coerceAtLeast(1)
              if (stepCh > 2) {
                val frameCount = rawCount / stepCh
                chunk = ShortArray(frameCount * 2)
                val tmp = ShortArray(rawCount)
                sb.get(tmp)
                for (f in 0 until frameCount) {
                  chunk[f * 2] = tmp[f * stepCh]
                  chunk[f * 2 + 1] = tmp[f * stepCh + 1]
                }
              } else {
                chunk = ShortArray(rawCount)
                sb.get(chunk)
              }
            }

            if (totalShorts + chunk.size > MAX_PCM_SAMPLES) {
              throw IllegalStateException("Track exceeds low-latency memory PCM limit.")
            }
            chunks.add(chunk)
            totalShorts += chunk.size
          }
          codec.releaseOutputBuffer(outIdx, false)
          if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
            outputDone = true
          }
        }
      }

      val finalChannels = if (channels > 2) 2 else channels.coerceAtLeast(1)
      val merged = ShortArray(totalShorts)
      var offset = 0
      for (c in chunks) {
        System.arraycopy(c, 0, merged, offset, c.size)
        offset += c.size
      }

      return DecodedAudio(pcm = merged, sampleRate = sampleRate, channels = finalChannels)
    } finally {
      try {
        codec?.stop()
        codec?.release()
      } catch (_: Exception) {
      }
      try {
        extractor.release()
      } catch (_: Exception) {
      }
    }
  }

  /**
   * Generates a 1 Hz crisp acoustic click/impulse track (12 ms decaying 1200 Hz pulse every second)
   * for millisecond-level multi-phone recording measurement in Audacity.
   */
  fun generateSyncTestImpulsePcm(durationSec: Int = 20): DecodedAudio {
    val sr = 48000
    val ch = 2
    val safeSec = durationSec.coerceIn(5, 60)
    val totalFrames = sr * safeSec
    val pcm = ShortArray(totalFrames * ch)
    val pulseFrames = (sr * 0.014).roundToInt() // 14 ms sharp transient pulse

    for (sec in 0 until safeSec) {
      val startFrame = sec * sr
      for (n in 0 until pulseFrames) {
        val frame = startFrame + n
        if (frame >= totalFrames) break
        val t = n.toDouble() / sr.toDouble()
        val env = exp(-t * 280.0)
        // Downbeat beep slightly brighter at sec % 4 == 0
        val freq = if (sec % 4 == 0) 1600.0 else 1100.0
        val sample = (sin(2.0 * PI * freq * t) * env * 28000.0).roundToInt().toShort()
        pcm[frame * 2] = sample
        pcm[frame * 2 + 1] = sample
      }
    }

    return DecodedAudio(pcm = pcm, sampleRate = sr, channels = ch)
  }
}
