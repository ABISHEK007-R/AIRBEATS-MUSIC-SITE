#include "AirBeatsOboeEngine.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <time.h>

namespace {
constexpr double kMinRate = 0.995;
constexpr double kMaxRate = 1.005;
constexpr double kNsPerSec = 1000000000.0;
constexpr double kMsPerNs = 1.0 / 1000000.0;
} // namespace

int64_t AirBeatsOboeEngine::getMonotonicNs() {
  struct timespec ts {};
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return static_cast<int64_t>(ts.tv_sec) * 1000000000LL + static_cast<int64_t>(ts.tv_nsec);
}

AirBeatsOboeEngine::~AirBeatsOboeEngine() {
  release();
}

bool AirBeatsOboeEngine::loadPcm(
    const int16_t* samples,
    int32_t totalInts,
    int32_t sampleRate,
    int32_t channels) {
  if (!samples || totalInts <= 0 || sampleRate <= 0 || (channels != 1 && channels != 2)) {
    return false;
  }

  std::lock_guard<std::mutex> lock(controlMutex_);
  closeStreamLocked();

  sourceSampleRate_ = sampleRate;
  sourceChannels_ = channels;
  totalSourceFrames_ = static_cast<int64_t>(totalInts) / static_cast<int64_t>(channels);

  pcmBuffer_.resize(static_cast<size_t>(totalInts));
  std::memcpy(pcmBuffer_.data(), samples, static_cast<size_t>(totalInts) * sizeof(int16_t));

  readCursorFrames_.store(0.0, std::memory_order_release);
  scheduledStartMonoNs_.store(0, std::memory_order_release);
  scheduledStartFrame_.store(0.0, std::memory_order_release);
  playbackRate_.store(1.0, std::memory_order_release);
  state_.store(static_cast<int32_t>(PlaybackState::PREPARED), std::memory_order_release);

  return openAndStartSilentStreamLocked();
}

bool AirBeatsOboeEngine::openAndStartSilentStreamLocked() {
  if (totalSourceFrames_ <= 0) return false;

  // Open at the device-native sample rate (omitting setSampleRate) so Oboe uses FastMixer
  // without forcing OS AudioFlinger resampling. Source rate mismatch is resampled lock-free
  // inside onAudioReady().
  oboe::AudioStreamBuilder builder;
  builder.setDirection(oboe::Direction::Output)
      ->setPerformanceMode(oboe::PerformanceMode::LowLatency)
      ->setSharingMode(oboe::SharingMode::Shared)
      ->setFormat(oboe::AudioFormat::I16)
      ->setChannelCount(2)
      ->setUsage(oboe::Usage::Media)
      ->setContentType(oboe::ContentType::Music)
      ->setDataCallback(this)
      ->setErrorCallback(this);

  oboe::Result openRes = builder.openStream(stream_);
  if (openRes != oboe::Result::OK || !stream_) {
    stream_.reset();
    return false;
  }

  streamSampleRate_ = std::max(8000, stream_->getSampleRate());
  streamChannels_ = std::max(1, stream_->getChannelCount());

  const int32_t burstFrames = std::max(64, stream_->getFramesPerBurst());
  stream_->setBufferSizeInFrames(burstFrames * 2);

  const oboe::AudioApi api = stream_->getAudioApi();
  audioApiCode_.store(api == oboe::AudioApi::AAudio ? 1 : 2, std::memory_order_release);

  // Conservative initial latency seed from burst size before first getTimestamp()
  const double initialLatMs =
      (static_cast<double>(stream_->getBufferSizeInFrames()) / static_cast<double>(streamSampleRate_)) * 1000.0 + 14.0;
  estimatedOutputLatencyMs_.store(std::clamp(initialLatMs, 8.0, 180.0), std::memory_order_release);
  hasHardwareTimestamp_.store(false, std::memory_order_release);

  state_.store(static_cast<int32_t>(PlaybackState::WARMING), std::memory_order_release);
  oboe::Result startRes = stream_->requestStart();
  return startRes == oboe::Result::OK;
}

void AirBeatsOboeEngine::closeStreamLocked() {
  if (stream_) {
    stream_->stop();
    stream_->close();
    stream_.reset();
  }
}

bool AirBeatsOboeEngine::prewarm() {
  std::lock_guard<std::mutex> lock(controlMutex_);
  if (totalSourceFrames_ <= 0) return false;
  if (!stream_) {
    return openAndStartSilentStreamLocked();
  }
  const int32_t st = state_.load(std::memory_order_acquire);
  if (st != static_cast<int32_t>(PlaybackState::PLAYING) &&
      st != static_cast<int32_t>(PlaybackState::ARMED)) {
    state_.store(static_cast<int32_t>(PlaybackState::WARMING), std::memory_order_release);
  }
  return true;
}

bool AirBeatsOboeEngine::scheduleStartAtMonoNs(int64_t targetMonoNs, double startPosMs) {
  if (totalSourceFrames_ <= 0) return false;
  {
    std::lock_guard<std::mutex> lock(controlMutex_);
    if (!stream_ && !openAndStartSilentStreamLocked()) {
      return false;
    }
  }

  const double clampedMs = std::max(0.0, startPosMs);
  const double targetFrame =
      std::min(static_cast<double>(totalSourceFrames_ - 1),
               (clampedMs / 1000.0) * static_cast<double>(sourceSampleRate_));

  scheduledStartFrame_.store(targetFrame, std::memory_order_release);
  scheduledStartMonoNs_.store(targetMonoNs, std::memory_order_release);
  playbackRate_.store(1.0, std::memory_order_release);
  state_.store(static_cast<int32_t>(PlaybackState::ARMED), std::memory_order_release);
  return true;
}

bool AirBeatsOboeEngine::pause() {
  state_.store(static_cast<int32_t>(PlaybackState::PAUSED), std::memory_order_release);
  playbackRate_.store(1.0, std::memory_order_release);
  return true;
}

bool AirBeatsOboeEngine::stop() {
  state_.store(static_cast<int32_t>(PlaybackState::PREPARED), std::memory_order_release);
  scheduledStartMonoNs_.store(0, std::memory_order_release);
  scheduledStartFrame_.store(0.0, std::memory_order_release);
  readCursorFrames_.store(0.0, std::memory_order_release);
  playbackRate_.store(1.0, std::memory_order_release);
  return true;
}

bool AirBeatsOboeEngine::seekToMs(double posMs) {
  if (totalSourceFrames_ <= 0) return false;
  const double clampedMs = std::max(0.0, posMs);
  const double frame = std::clamp(
      (clampedMs / 1000.0) * static_cast<double>(sourceSampleRate_),
      0.0,
      static_cast<double>(std::max<int64_t>(0, totalSourceFrames_ - 1)));
  readCursorFrames_.store(frame, std::memory_order_release);
  scheduledStartFrame_.store(frame, std::memory_order_release);
  return true;
}

bool AirBeatsOboeEngine::setPlaybackRate(double rate) {
  const double safe = std::clamp(rate, kMinRate, kMaxRate);
  playbackRate_.store(safe, std::memory_order_release);
  return true;
}

void AirBeatsOboeEngine::release() {
  std::lock_guard<std::mutex> lock(controlMutex_);
  state_.store(static_cast<int32_t>(PlaybackState::IDLE), std::memory_order_release);
  closeStreamLocked();
  pcmBuffer_.clear();
  pcmBuffer_.shrink_to_fit();
  totalSourceFrames_ = 0;
}

void AirBeatsOboeEngine::updateLatencyEstimate(oboe::AudioStream* stream, int64_t nowNs) {
  if (!stream) return;
  auto tsRes = stream->getTimestamp(CLOCK_MONOTONIC);
  if (tsRes != oboe::Result::OK) return;

  const int64_t hwFrame = tsRes.value().position;
  const int64_t hwTimeNs = tsRes.value().timestamp;
  const int64_t framesWritten = stream->getFramesWritten();
  if (hwFrame < 0 || framesWritten <= hwFrame || hwTimeNs <= 0) return;

  lastHwFramePosition_.store(hwFrame, std::memory_order_release);
  lastHwTimestampNs_.store(hwTimeNs, std::memory_order_release);
  lastFramesWritten_.store(framesWritten, std::memory_order_release);

  const double queuedMs =
      (static_cast<double>(framesWritten - hwFrame) / static_cast<double>(streamSampleRate_)) * 1000.0;
  const double ageMs = static_cast<double>(nowNs - hwTimeNs) * kMsPerNs;
  const double rawLatencyMs = queuedMs - ageMs;

  if (std::isfinite(rawLatencyMs) && rawLatencyMs >= 3.0 && rawLatencyMs <= 350.0) {
    const double prev = estimatedOutputLatencyMs_.load(std::memory_order_acquire);
    const double smoothed = hasHardwareTimestamp_.load(std::memory_order_acquire)
        ? (prev * 0.88 + rawLatencyMs * 0.12)
        : rawLatencyMs;
    estimatedOutputLatencyMs_.store(smoothed, std::memory_order_release);
    hasHardwareTimestamp_.store(true, std::memory_order_release);
  }
}

void AirBeatsOboeEngine::getTelemetry(double outValues[11]) {
  const int64_t nowNs = getMonotonicNs();
  const double cursor = readCursorFrames_.load(std::memory_order_acquire);
  const double posMs = sourceSampleRate_ > 0
      ? (cursor / static_cast<double>(sourceSampleRate_)) * 1000.0
      : 0.0;
  const double durMs = sourceSampleRate_ > 0
      ? (static_cast<double>(totalSourceFrames_) / static_cast<double>(sourceSampleRate_)) * 1000.0
      : 0.0;
  const int32_t st = state_.load(std::memory_order_acquire);

  outValues[0] = static_cast<double>(st);
  outValues[1] = posMs;
  outValues[2] = static_cast<double>(nowNs) * kMsPerNs;
  outValues[3] = estimatedOutputLatencyMs_.load(std::memory_order_acquire);
  outValues[4] = playbackRate_.load(std::memory_order_acquire);
  outValues[5] = static_cast<double>(audioApiCode_.load(std::memory_order_acquire));
  outValues[6] = st == static_cast<int32_t>(PlaybackState::ENDED) ? 1.0 : 0.0;
  outValues[7] = durMs;
  outValues[8] = static_cast<double>(lastHwFramePosition_.load(std::memory_order_acquire));
  outValues[9] = static_cast<double>(lastHwTimestampNs_.load(std::memory_order_acquire)) * kMsPerNs;
  outValues[10] = static_cast<double>(lastFramesWritten_.load(std::memory_order_acquire));
}

oboe::DataCallbackResult AirBeatsOboeEngine::onAudioReady(
    oboe::AudioStream* audioStream,
    void* audioData,
    int32_t numFrames) {
  auto* out = static_cast<int16_t*>(audioData);
  const int32_t outChannels = streamChannels_;
  const int64_t nowNs = getMonotonicNs();

  updateLatencyEstimate(audioStream, nowNs);

  int32_t curState = state_.load(std::memory_order_acquire);
  const double frameDurNs = kNsPerSec / static_cast<double>(streamSampleRate_);
  int32_t startOutOffset = 0;

  if (curState == static_cast<int32_t>(PlaybackState::ARMED)) {
    const int64_t targetNs = scheduledStartMonoNs_.load(std::memory_order_acquire);
    const int64_t bufDurNs = static_cast<int64_t>(std::llround(static_cast<double>(numFrames) * frameDurNs));
    if (targetNs > nowNs + bufDurNs) {
      std::memset(out, 0, static_cast<size_t>(numFrames * outChannels) * sizeof(int16_t));
      return oboe::DataCallbackResult::Continue;
    }

    double baseFrame = scheduledStartFrame_.load(std::memory_order_acquire);
    if (targetNs <= nowNs) {
      const double lateSec = static_cast<double>(nowNs - targetNs) / kNsPerSec;
      baseFrame += lateSec * static_cast<double>(sourceSampleRate_);
      startOutOffset = 0;
    } else {
      startOutOffset = std::clamp(
          static_cast<int32_t>(std::llround(static_cast<double>(targetNs - nowNs) / frameDurNs)),
          0,
          std::max(0, numFrames - 1));
    }

    if (startOutOffset > 0) {
      std::memset(out, 0, static_cast<size_t>(startOutOffset * outChannels) * sizeof(int16_t));
    }
    readCursorFrames_.store(baseFrame, std::memory_order_release);
    state_.store(static_cast<int32_t>(PlaybackState::PLAYING), std::memory_order_release);
    curState = static_cast<int32_t>(PlaybackState::PLAYING);
  }

  if (curState != static_cast<int32_t>(PlaybackState::PLAYING) || totalSourceFrames_ <= 0) {
    std::memset(out, 0, static_cast<size_t>(numFrames * outChannels) * sizeof(int16_t));
    return oboe::DataCallbackResult::Continue;
  }

  double cursor = readCursorFrames_.load(std::memory_order_acquire);
  const double step = playbackRate_.load(std::memory_order_acquire) *
      (static_cast<double>(sourceSampleRate_) / static_cast<double>(streamSampleRate_));
  const int64_t maxIdx = totalSourceFrames_ - 1;
  const int16_t* src = pcmBuffer_.data();

  for (int32_t i = startOutOffset; i < numFrames; ++i) {
    const int64_t idx0 = static_cast<int64_t>(cursor);
    if (idx0 >= totalSourceFrames_) {
      // Pad remaining buffer with silence and mark ENDED
      const size_t remSamples = static_cast<size_t>((numFrames - i) * outChannels);
      std::memset(out + (i * outChannels), 0, remSamples * sizeof(int16_t));
      readCursorFrames_.store(static_cast<double>(totalSourceFrames_), std::memory_order_release);
      state_.store(static_cast<int32_t>(PlaybackState::ENDED), std::memory_order_release);
      return oboe::DataCallbackResult::Continue;
    }

    const int64_t idx1 = std::min(idx0 + 1, maxIdx);
    const double frac = cursor - static_cast<double>(idx0);

    if (sourceChannels_ == 2) {
      const size_t base0 = static_cast<size_t>(idx0 * 2);
      const size_t base1 = static_cast<size_t>(idx1 * 2);
      const double l = static_cast<double>(src[base0]) +
          frac * (static_cast<double>(src[base1]) - static_cast<double>(src[base0]));
      const double r = static_cast<double>(src[base0 + 1]) +
          frac * (static_cast<double>(src[base1 + 1]) - static_cast<double>(src[base0 + 1]));
      out[i * outChannels] = static_cast<int16_t>(std::llround(l));
      if (outChannels > 1) {
        out[i * outChannels + 1] = static_cast<int16_t>(std::llround(r));
      }
    } else {
      const double m = static_cast<double>(src[idx0]) +
          frac * (static_cast<double>(src[idx1]) - static_cast<double>(src[idx0]));
      const int16_t s = static_cast<int16_t>(std::llround(m));
      for (int32_t c = 0; c < outChannels; ++c) {
        out[i * outChannels + c] = s;
      }
    }

    cursor += step;
  }

  readCursorFrames_.store(cursor, std::memory_order_release);
  return oboe::DataCallbackResult::Continue;
}

void AirBeatsOboeEngine::onErrorAfterClose(oboe::AudioStream*, oboe::Result error) {
  if (error == oboe::Result::ErrorDisconnected) {
    // Re-open seamlessly on route change (e.g., speaker <-> wired/BT)
    std::lock_guard<std::mutex> lock(controlMutex_);
    openAndStartSilentStreamLocked();
  }
}
