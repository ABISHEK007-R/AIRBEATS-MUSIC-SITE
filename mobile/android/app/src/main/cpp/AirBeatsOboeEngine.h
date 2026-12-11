#pragma once

#include <atomic>
#include <cstdint>
#include <memory>
#include <mutex>
#include <vector>
#include <oboe/Oboe.h>

class AirBeatsOboeEngine : public oboe::AudioStreamDataCallback,
                           public oboe::AudioStreamErrorCallback {
public:
  enum class PlaybackState : int32_t {
    IDLE = 0,
    PREPARED = 1,
    WARMING = 2,
    ARMED = 3,
    PLAYING = 4,
    PAUSED = 5,
    ENDED = 6,
  };

  AirBeatsOboeEngine() = default;
  ~AirBeatsOboeEngine() override;

  bool loadPcm(const int16_t* samples, int32_t totalInts, int32_t sampleRate, int32_t channels);
  bool prewarm();
  bool scheduleStartAtMonoNs(int64_t targetMonoNs, double startPosMs);
  bool pause();
  bool stop();
  bool seekToMs(double posMs);
  bool setPlaybackRate(double rate);
  void release();

  void getTelemetry(double outValues[11]);
  static int64_t getMonotonicNs();

  oboe::DataCallbackResult onAudioReady(
      oboe::AudioStream* audioStream,
      void* audioData,
      int32_t numFrames) override;

  void onErrorAfterClose(oboe::AudioStream* audioStream, oboe::Result error) override;

private:
  bool openAndStartSilentStreamLocked();
  void closeStreamLocked();
  void updateLatencyEstimate(oboe::AudioStream* stream, int64_t nowNs);

  std::mutex controlMutex_;
  std::shared_ptr<oboe::AudioStream> stream_;

  std::vector<int16_t> pcmBuffer_;
  int32_t sourceSampleRate_ = 48000;
  int32_t sourceChannels_ = 2;
  int64_t totalSourceFrames_ = 0;

  int32_t streamSampleRate_ = 48000;
  int32_t streamChannels_ = 2;

  std::atomic<int32_t> state_{static_cast<int32_t>(PlaybackState::IDLE)};
  std::atomic<int64_t> scheduledStartMonoNs_{0};
  std::atomic<double> scheduledStartFrame_{0.0};
  std::atomic<double> readCursorFrames_{0.0};
  std::atomic<double> playbackRate_{1.0};
  std::atomic<double> estimatedOutputLatencyMs_{28.0};
  std::atomic<bool> hasHardwareTimestamp_{false};
  std::atomic<int32_t> audioApiCode_{0}; // 1 = AAudio, 2 = OpenSLES
  std::atomic<int64_t> lastHwFramePosition_{0};
  std::atomic<int64_t> lastHwTimestampNs_{0};
  std::atomic<int64_t> lastFramesWritten_{0};
};
