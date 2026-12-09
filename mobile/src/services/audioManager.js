import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';

let rntp = null;
let rntpModule = null;
try {
  rntpModule = require('react-native-track-player');
  rntp = rntpModule.default;
} catch {
  rntp = null;
}

class BackgroundAudioManager {
  constructor() {
    this.initialized = false;
    this.usingRntp = false;
    this.expoSound = null;
    this.onStatusChange = null;
  }

  async init(onStatusChange) {
    this.onStatusChange = onStatusChange;
    if (this.initialized) return;

    if (rntp && rntpModule) {
      try {
        const { Capability, AppKilledPlaybackBehavior } = rntpModule;
        await rntp.setupPlayer({ autoHandleInterruptions: true });
        await rntp.updateOptions({
          android: {
            appKilledPlaybackBehavior:
              AppKilledPlaybackBehavior.ContinuePlayback,
          },
          capabilities: [
            Capability.Play,
            Capability.Pause,
            Capability.SkipToNext,
            Capability.SkipToPrevious,
            Capability.SeekTo,
            Capability.Stop,
          ],
          compactCapabilities: [
            Capability.Play,
            Capability.Pause,
            Capability.SkipToNext,
          ],
          progressUpdateEventInterval: 1,
        });
        this.usingRntp = true;
        this.initialized = true;
        return;
      } catch (err) {
        console.warn('RNTP setup unavailable, falling back to Expo Audio:', err?.message);
      }
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      interruptionModeIOS: InterruptionModeIOS.DoNotMix,
      interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    this.usingRntp = false;
    this.initialized = true;
  }

  async playTrack({ id, title, artist, album, artwork, url, durationMs }) {
    await this.init(this.onStatusChange);

    if (this.usingRntp) {
      await rntp.reset();
      await rntp.add({
        id: String(id),
        url,
        title,
        artist,
        album: album || 'AirBeats',
        artwork: artwork || undefined,
        duration: durationMs ? Math.round(durationMs / 1000) : undefined,
      });
      await rntp.play();
      return;
    }

    if (this.expoSound) {
      await this.expoSound.unloadAsync();
      this.expoSound = null;
    }
    const { sound } = await Audio.Sound.createAsync(
      { uri: url },
      { shouldPlay: true, progressUpdateIntervalMillis: 500 },
      (status) => {
        if (this.onStatusChange && status.isLoaded) {
          this.onStatusChange({
            isPlaying: status.isPlaying,
            positionSec: (status.positionMillis || 0) / 1000,
            durationSec: (status.durationMillis || durationMs || 0) / 1000,
            didJustFinish: Boolean(status.didJustFinish),
          });
        }
      }
    );
    this.expoSound = sound;
  }

  async togglePlayPause(currentlyPlaying) {
    if (this.usingRntp) {
      if (currentlyPlaying) {
        await rntp.pause();
      } else {
        await rntp.play();
      }
      return !currentlyPlaying;
    }
    if (!this.expoSound) return false;
    if (currentlyPlaying) {
      await this.expoSound.pauseAsync();
      return false;
    }
    await this.expoSound.playAsync();
    return true;
  }

  async seekToSeconds(seconds) {
    if (this.usingRntp) {
      await rntp.seekTo(seconds);
      return;
    }
    if (this.expoSound) {
      await this.expoSound.setPositionAsync(Math.max(0, Math.round(seconds * 1000)));
    }
  }

  async getProgress() {
    if (this.usingRntp) {
      const progress = await rntp.getProgress();
      const state = await rntp.getPlaybackState();
      const { State } = rntpModule;
      return {
        isPlaying: state.state === State.Playing,
        positionSec: progress.position || 0,
        durationSec: progress.duration || 0,
      };
    }
    if (this.expoSound) {
      const status = await this.expoSound.getStatusAsync();
      if (status.isLoaded) {
        return {
          isPlaying: status.isPlaying,
          positionSec: (status.positionMillis || 0) / 1000,
          durationSec: (status.durationMillis || 0) / 1000,
        };
      }
    }
    return { isPlaying: false, positionSec: 0, durationSec: 0 };
  }

  async stop() {
    if (this.usingRntp) {
      await rntp.reset();
    }
    if (this.expoSound) {
      await this.expoSound.unloadAsync();
      this.expoSound = null;
    }
  }
}

export const audioManager = new BackgroundAudioManager();
