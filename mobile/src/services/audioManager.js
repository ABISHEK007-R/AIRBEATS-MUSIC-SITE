import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
import { NativeModules, Platform } from 'react-native';
import { SYNC_CONFIG } from '../config/syncConfig';
import { setRemoteQueueCallbacks } from './playbackService';

const { AirBeatsNative } = NativeModules;

let rntp = null;
let rntpModule = null;
try {
  rntpModule = require('react-native-track-player');
  rntp = rntpModule.default;
} catch {
  rntp = null;
}

const STREAM_HEADERS = {
  'User-Agent': 'AirBeats/1.3.0 (Android)',
};

class BackgroundAudioManager {
  constructor() {
    this.rntpReady = false;
    this.expoAudioReady = false;
    this.usingRntp = false;
    this.usingNativeOboe = false;
    this.activeEngineName = 'EXPO_AV_FALLBACK';
    this.nativeTelemetryPollTimer = null;
    this.nativeEndEmittedForToken = 0;
    this.rntpListenersBound = false;
    this.expoSound = null;
    this.intendedPlaying = false;
    this.playCommandAtMs = 0;
    this.hasConfirmedPlayingForToken = 0;
    this.explicitPauseRequestedForToken = 0;
    this._rntpKickToken = 0;
    this._expoKickToken = 0;
    this.currentDurationSec = 0;
    this.currentTrackMeta = null;
    this.finishNotifiedForToken = 0;
    this.repeatOneEnabled = false;
    this.playToken = 0;
    this.isSwitchingTrack = false;
    this.lastLoadTs = 0;
    this.onStatusChange = null;
    this.onRemoteNext = null;
    this.onRemotePrevious = null;
  }

  getActiveEngineName() {
    return this.activeEngineName;
  }

  stopNativePoll() {
    if (this.nativeTelemetryPollTimer) {
      clearInterval(this.nativeTelemetryPollTimer);
      this.nativeTelemetryPollTimer = null;
    }
  }

  async stopNativeEngine() {
    this.stopNativePoll();
    this.usingNativeOboe = false;
    if (AirBeatsNative?.releaseNativeAudio) {
      await AirBeatsNative.releaseNativeAudio().catch(() => {});
    }
  }

  setCallbacks({ onStatusChange, onRemoteNext, onRemotePrevious }) {
    if (onStatusChange) this.onStatusChange = onStatusChange;
    if (onRemoteNext) this.onRemoteNext = onRemoteNext;
    if (onRemotePrevious) this.onRemotePrevious = onRemotePrevious;
    setRemoteQueueCallbacks({
      onNext: this.onRemoteNext,
      onPrevious: this.onRemotePrevious,
      onRemotePause: () => this.markExplicitPause(),
      onRemotePlay: () => {
        this.explicitPauseRequestedForToken = 0;
        this.intendedPlaying = true;
        this.playCommandAtMs = Date.now();
      },
    });
  }

  markExplicitPause(token = this.playToken) {
    this.intendedPlaying = false;
    this.explicitPauseRequestedForToken = token;
  }

  isWithinPlayArmWindow(token = this.playToken) {
    if (!this.intendedPlaying || this.explicitPauseRequestedForToken === token) {
      return false;
    }
    if (this.isSwitchingTrack) return true;
    if (this.hasConfirmedPlayingForToken !== token) {
      return Date.now() - this.playCommandAtMs < 3500;
    }
    return Date.now() - this.playCommandAtMs < 1500;
  }

  async ensureRntpReady() {
    if (!rntp || !rntpModule) return false;
    if (this.rntpReady) return true;

    const { Capability, AppKilledPlaybackBehavior, Event, State } = rntpModule;
    try {
      try {
        await rntp.setupPlayer({
          autoHandleInterruptions: true,
          minBuffer: 8,
          maxBuffer: 35,
          playBuffer: 0.45,
          backBuffer: 6,
        });
      } catch (setupErr) {
        // Ignore harmless "already initialized" across reloads
        const msg = String(setupErr?.message || '');
        if (!msg.toLowerCase().includes('already')) {
          throw setupErr;
        }
      }

      await rntp.updateOptions({
        android: {
          appKilledPlaybackBehavior: AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification,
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

      if (!this.rntpListenersBound) {
        this.rntpListenersBound = true;

        rntp.addEventListener(Event.PlaybackState, async (event) => {
          if (!this.usingRntp || this.isSwitchingTrack) return;
          const st = event?.state;

          if (st === State.Playing) {
            this.hasConfirmedPlayingForToken = this.playToken;
            this.explicitPauseRequestedForToken = 0;
            this.intendedPlaying = true;
            const prog = await this.getProgress().catch(() => null);
            this.onStatusChange?.({
              isPlaying: true,
              isBuffering: false,
              positionSec: prog?.positionSec || 0,
              durationSec: Math.max(prog?.durationSec || 0, this.currentDurationSec),
              didJustFinish: false,
            });
          } else if (st === State.Buffering || st === State.Loading || st === State.Ready) {
            this.onStatusChange?.({
              isPlaying: this.intendedPlaying,
              isBuffering: st !== State.Ready,
              positionSec: null,
              durationSec: this.currentDurationSec,
              didJustFinish: false,
            });
          } else if (st === State.Paused || st === State.Stopped) {
            if (this.isWithinPlayArmWindow(this.playToken)) {
              if (
                st === State.Paused &&
                this.hasConfirmedPlayingForToken !== this.playToken &&
                this._rntpKickToken !== this.playToken
              ) {
                this._rntpKickToken = this.playToken;
                rntp.play().catch(() => {});
              }
              return;
            }
            if (Date.now() - this.lastLoadTs < 1200 && st === State.Stopped) return;
            this.intendedPlaying = false;
            this.onStatusChange?.({
              isPlaying: false,
              isBuffering: false,
              positionSec: null,
              durationSec: this.currentDurationSec,
              didJustFinish: false,
            });
          } else if (st === State.Ended) {
            if (Date.now() - this.lastLoadTs < 900) return;
            this.notifyFinishedOnce();
          } else if (st === State.Error) {
            await this.fallbackCurrentTrackToExpo();
          }
        });

        rntp.addEventListener(Event.PlaybackQueueEnded, (event) => {
          if (!this.usingRntp || this.isSwitchingTrack) return;
          if (Date.now() - this.lastLoadTs < 900) return;
          if ((event?.position || 0) > 1) {
            this.notifyFinishedOnce();
          }
        });

        rntp.addEventListener(Event.PlaybackError, async () => {
          if (!this.usingRntp) return;
          await this.fallbackCurrentTrackToExpo();
        });
      }

      this.rntpReady = true;
      return true;
    } catch (err) {
      console.warn('RNTP setup unavailable, using Expo AV:', err?.message);
      this.rntpReady = false;
      return false;
    }
  }

  async ensureExpoAudioMode() {
    if (this.expoAudioReady) return;
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      interruptionModeIOS: InterruptionModeIOS.DoNotMix,
      interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    this.expoAudioReady = true;
  }

  setRepeatOne(enabled) {
    this.repeatOneEnabled = Boolean(enabled);
    if (this.usingRntp && rntp && rntpModule?.RepeatMode) {
      const mode = this.repeatOneEnabled ? rntpModule.RepeatMode.Track : rntpModule.RepeatMode.Off;
      rntp.setRepeatMode?.(mode)?.catch?.(() => {});
    }
    if (this.expoSound && typeof this.expoSound.setIsLoopingAsync === 'function') {
      this.expoSound.setIsLoopingAsync(this.repeatOneEnabled).catch(() => {});
    }
  }

  async replayFromStart() {
    this.finishNotifiedForToken = 0;
    this.explicitPauseRequestedForToken = 0;
    this.intendedPlaying = true;
    this.playCommandAtMs = Date.now();
    this.lastLoadTs = Date.now();
    try {
      if (this.usingNativeOboe && AirBeatsNative?.scheduleNativeSyncStart && AirBeatsNative?.getMonotonicMs) {
        const nowM = await AirBeatsNative.getMonotonicMs();
        await AirBeatsNative.scheduleNativeSyncStart(nowM + 8, 0);
        return true;
      }
      if (this.usingRntp && rntp) {
        await rntp.seekTo(0);
        await rntp.play();
        return true;
      }
      if (this.expoSound) {
        if (typeof this.expoSound.replayAsync === 'function') {
          await this.expoSound.replayAsync();
        } else {
          await this.expoSound.setStatusAsync({ positionMillis: 0, shouldPlay: true });
        }
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  notifyFinishedOnce() {
    if (this.repeatOneEnabled) {
      this.replayFromStart().then((ok) => {
        if (ok) {
          this.onStatusChange?.({
            isPlaying: true,
            isBuffering: false,
            positionSec: 0,
            durationSec: this.currentDurationSec,
            didJustFinish: false,
          });
        } else if (this.finishNotifiedForToken !== this.playToken) {
          this.finishNotifiedForToken = this.playToken;
          this.intendedPlaying = false;
          this.onStatusChange?.({
            isPlaying: false,
            isBuffering: false,
            positionSec: this.currentDurationSec,
            durationSec: this.currentDurationSec,
            didJustFinish: true,
          });
        }
      });
      return;
    }
    if (this.finishNotifiedForToken === this.playToken) return;
    this.finishNotifiedForToken = this.playToken;
    this.intendedPlaying = false;
    this.onStatusChange?.({
      isPlaying: false,
      isBuffering: false,
      positionSec: this.currentDurationSec,
      durationSec: this.currentDurationSec,
      didJustFinish: true,
    });
  }

  async unloadExpoSound() {
    if (this.expoSound) {
      const oldSound = this.expoSound;
      this.expoSound = null;
      try {
        oldSound.setOnPlaybackStatusUpdate(null);
        await oldSound.unloadAsync();
      } catch {
        // Safe cleanup
      }
    }
  }

  async unloadAllPlayers({ keepRntp = false } = {}) {
    await this.stopNativeEngine().catch(() => {});
    if (!keepRntp && this.usingRntp && rntp) {
      this.usingRntp = false;
      try {
        await rntp.stop();
      } catch {
        // Ignore RNTP stop errors
      }
      try {
        await rntp.reset();
      } catch {
        // Ignore RNTP reset errors
      }
    }
    await this.unloadExpoSound();
  }

  async fallbackCurrentTrackToExpo() {
    const trackMeta = this.currentTrackMeta;
    const token = this.playToken;
    if (!trackMeta?.url) return;
    try {
      this.usingRntp = false;
      try {
        await rntp?.stop();
        await rntp?.reset();
      } catch {
        // Ignore RNTP cleanup errors during fallback
      }
      await this.playWithExpoAv(trackMeta, token);
    } catch (err) {
      if (token !== this.playToken) return;
      if (trackMeta.fallbackUrl && trackMeta.fallbackUrl !== trackMeta.url) {
        try {
          await this.playWithExpoAv({ ...trackMeta, url: trackMeta.fallbackUrl }, token);
          return;
        } catch {
          // Fall through to error status
        }
      }
      if (token !== this.playToken) return;
      this.intendedPlaying = false;
      this.onStatusChange?.({
        isPlaying: false,
        isBuffering: false,
        positionSec: 0,
        durationSec: this.currentDurationSec,
        didJustFinish: false,
        error: err?.message || 'Unable to stream track.',
      });
    }
  }

  async resolveLoopbackProxyUri(rawUrl) {
    const urlStr = String(rawUrl || '');
    if (!urlStr.startsWith('http://127.0.0.1:')) return urlStr;
    if (Platform.OS !== 'android' || !AirBeatsNative?.ensureLoopbackProxyReady) return urlStr;
    try {
      const idx = urlStr.lastIndexOf('/track/');
      const rawKey = idx >= 0 ? urlStr.slice(idx + 7).split('?')[0] : '';
      if (!rawKey) return urlStr;
      const res = await AirBeatsNative.ensureLoopbackProxyReady(rawKey);
      if (res?.playUri) return res.playUri;
    } catch {
      // Keep original loopback URL if check throws
    }
    return urlStr;
  }

  async playWithExpoAv(
    trackMeta,
    token,
    { autoPlay = true, initialSeekSec = 0, prewarmHardware = false } = {}
  ) {
    await this.ensureExpoAudioMode();
    await this.unloadExpoSound();
    if (token !== this.playToken) return;

    this.usingRntp = false;
    const { durationMs, fallbackUrl } = trackMeta;
    let resolvedUri = await this.resolveLoopbackProxyUri(trackMeta.url);
    let isLocalFile = String(resolvedUri || '').startsWith('file://');
    let isLoopbackProxy = String(resolvedUri || '').startsWith('http://127.0.0.1:');

    const createSoundWithRecovery = async (targetUri) => {
      const targetLocal = String(targetUri || '').startsWith('file://');
      const targetLoopback = String(targetUri || '').startsWith('http://127.0.0.1:');
      return Audio.Sound.createAsync(
        targetLocal || targetLoopback ? { uri: targetUri } : { uri: targetUri, headers: STREAM_HEADERS },
        {
          shouldPlay: autoPlay,
          isLooping: Boolean(this.repeatOneEnabled),
          positionMillis: initialSeekSec > 0 ? Math.round(initialSeekSec * 1000) : 0,
          progressUpdateIntervalMillis: 240,
        },
        (status) => {
          if (token !== this.playToken || !status.isLoaded) return;
          const reportedDurSec = (status.durationMillis || durationMs || 0) / 1000;
          if (reportedDurSec > 0) this.currentDurationSec = reportedDurSec;

          if (status.isPlaying) {
            this.hasConfirmedPlayingForToken = token;
            this.explicitPauseRequestedForToken = 0;
          }

          const arming = this.isWithinPlayArmWindow(token);
          if (
            arming &&
            !status.isPlaying &&
            !status.shouldPlay &&
            !status.isBuffering &&
            this._expoKickToken !== token &&
            this.expoSound
          ) {
            this._expoKickToken = token;
            this.expoSound.playAsync().catch(() => {});
          }

          const isPlayingOrPending = Boolean(
            status.isPlaying || (status.isBuffering && status.shouldPlay) || arming
          );
          if (!arming || status.isPlaying) {
            this.intendedPlaying = isPlayingOrPending;
          }

          this.onStatusChange?.({
            isPlaying: isPlayingOrPending,
            isBuffering: Boolean(
              (status.isBuffering && !status.isPlaying) || (arming && !status.isPlaying)
            ),
            positionSec: (status.positionMillis || 0) / 1000,
            durationSec: this.currentDurationSec,
            didJustFinish: false,
          });

          if (status.didJustFinish) {
            this.notifyFinishedOnce();
          }
        }
      );
    };

    let sound;
    try {
      const created = await createSoundWithRecovery(resolvedUri);
      sound = created.sound;
    } catch (primaryErr) {
      if (fallbackUrl && fallbackUrl !== resolvedUri) {
        resolvedUri = fallbackUrl;
        isLocalFile = String(resolvedUri).startsWith('file://');
        isLoopbackProxy = String(resolvedUri).startsWith('http://127.0.0.1:');
        const created = await createSoundWithRecovery(resolvedUri);
        sound = created.sound;
      } else {
        throw primaryErr;
      }
    }

    if (token !== this.playToken) {
      await sound.unloadAsync().catch(() => {});
      return;
    }

    this.expoSound = sound;
    this.intendedPlaying = Boolean(autoPlay);
    this.playCommandAtMs = autoPlay ? Date.now() : 0;

    if (autoPlay) {
      this.explicitPauseRequestedForToken = 0;
      await sound.playAsync().catch(() => {});
    } else if (prewarmHardware && (isLocalFile || isLoopbackProxy)) {
      // Pre-allocate Android AudioTrack + silent PCM buffer so resumePrepared() starts in <20ms
      try {
        const seekMs = initialSeekSec > 0 ? Math.round(initialSeekSec * 1000) : 0;
        await sound.setVolumeAsync(0);
        await sound.playAsync();
        await new Promise((r) => setTimeout(r, 25));
        await sound.pauseAsync();
        await sound.setPositionAsync(seekMs);
        await sound.setVolumeAsync(1);
        this.intendedPlaying = false;
      } catch {
        await sound.setVolumeAsync(1).catch(() => {});
      }
    }
  }

  async _loadTrackInternal(
    trackMeta,
    { autoPlay = true, initialSeekSec = 0, preferLowLatencyLocal = false } = {}
  ) {
    this.playToken += 1;
    const token = this.playToken;
    this.isSwitchingTrack = true;
    this.lastLoadTs = Date.now();
    this.playCommandAtMs = autoPlay ? Date.now() : 0;
    this.hasConfirmedPlayingForToken = 0;
    this.explicitPauseRequestedForToken = autoPlay ? 0 : token;
    this.finishNotifiedForToken = 0;
    this.currentTrackMeta = trackMeta;
    this.currentDurationSec = trackMeta.durationMs ? trackMeta.durationMs / 1000 : 0;
    this.intendedPlaying = Boolean(autoPlay);

    try {
      await this.unloadAllPlayers();
      if (token !== this.playToken) return token;

    const { id, title, artist, album, artwork, url, durationMs } = trackMeta;
    const isLocalFile = String(url || '').startsWith('file://');
    const isLoopbackProxy = String(url || '').startsWith('http://127.0.0.1:');
    const isTestImpulse = String(url || '') === 'pcm://sync-test-impulse';

    if (
      SYNC_CONFIG.preferNativeAudioEngine &&
      Platform.OS === 'android' &&
      (preferLowLatencyLocal || isTestImpulse) &&
      (isLocalFile || isTestImpulse) &&
      AirBeatsNative?.prepareNativeSyncTrack
    ) {
      try {
        await rntp?.reset().catch(() => {});
        await this.unloadExpoSound();
        const prep = isTestImpulse
          ? await AirBeatsNative.prepareSyncTestImpulse(20)
          : await AirBeatsNative.prepareNativeSyncTrack(url);

        if (token !== this.playToken) return token;
        if (prep?.ready) {
          this.usingNativeOboe = true;
          this.usingRntp = false;
          this.activeEngineName = prep.engineName || 'OBOE_AAUDIO_LOW_LATENCY';
          if (prep.durationMs > 0) this.currentDurationSec = prep.durationMs / 1000;
          if (initialSeekSec > 0) {
            await AirBeatsNative.seekNativeSyncMs(initialSeekSec * 1000).catch(() => {});
          }
          if (autoPlay && AirBeatsNative?.getMonotonicMs) {
            const nowM = await AirBeatsNative.getMonotonicMs();
            await AirBeatsNative.scheduleNativeSyncStart(nowM + 8, initialSeekSec * 1000);
          }
          this.stopNativePoll();
          this.nativeTelemetryPollTimer = setInterval(async () => {
            if (!this.usingNativeOboe || token !== this.playToken) return;
            const tele = await AirBeatsNative.getNativeAudioTelemetry().catch(() => null);
            if (!tele) return;
            this.intendedPlaying = Boolean(tele.isPlaying || tele.isArmed);
            this.activeEngineName = tele.engineName || this.activeEngineName;
            this.onStatusChange?.({
              isPlaying: Boolean(tele.isPlaying),
              isBuffering: false,
              positionSec: (tele.positionMs || 0) / 1000,
              durationSec: (tele.durationMs || 0) / 1000 || this.currentDurationSec,
              didJustFinish: Boolean(tele.didFinish),
            });
            if (tele.didFinish) {
              this.notifyFinishedOnce();
            }
          }, 160);
          return token;
        }
      } catch (err) {
        if (!SYNC_CONFIG.fallbackToExpoAv) {
          throw err;
        }
        await this.stopNativeEngine();
      }
    } else {
      await this.stopNativeEngine();
    }

    if (preferLowLatencyLocal && (isLocalFile || isLoopbackProxy)) {
      this.activeEngineName = isLoopbackProxy ? 'EXPO_AV_PROGRESSIVE_30' : 'EXPO_AV_FALLBACK';
      try {
        await rntp?.reset();
      } catch {
        // Ignore RNTP reset if uninitialized
      }
      await this.playWithExpoAv(trackMeta, token, {
        autoPlay,
        initialSeekSec,
        prewarmHardware: !autoPlay,
      });
      return token;
    }

    const rntpAvailable = await this.ensureRntpReady();

    if (token !== this.playToken) return token;

    if (rntpAvailable) {
      await this.unloadExpoSound();
      try {
        const rntpUri = isLoopbackProxy ? await this.resolveLoopbackProxyUri(url) : url;
        const rntpLocalOrLoopback =
          String(rntpUri || '').startsWith('file://') || String(rntpUri || '').startsWith('http://127.0.0.1:');
        await rntp.stop().catch(() => {});
        await rntp.reset().catch(() => {});
        this.usingRntp = true;
        this.activeEngineName = 'RNTP_EXOPLAYER';
        await rntp.setQueue([
          {
            id: String(id),
            url: rntpUri,
            title,
            artist,
            album: album || 'AirBeats',
            artwork: artwork || undefined,
            duration: durationMs ? Math.round(durationMs / 1000) : undefined,
            headers: rntpLocalOrLoopback ? undefined : STREAM_HEADERS,
          },
        ]);
        if (token !== this.playToken) return token;
        if (rntpModule?.RepeatMode) {
          await rntp
            .setRepeatMode?.(this.repeatOneEnabled ? rntpModule.RepeatMode.Track : rntpModule.RepeatMode.Off)
            ?.catch?.(() => {});
        }
        if (initialSeekSec > 0.2) {
          await rntp.seekTo(initialSeekSec).catch(() => {});
        }
        if (autoPlay) {
          this.playCommandAtMs = Date.now();
          this.explicitPauseRequestedForToken = 0;
          await rntp.play();
        }
        return token;
      } catch (err) {
        this.usingRntp = false;
        await rntp?.reset().catch(() => {});
        console.warn('RNTP load failed, falling back cleanly to Expo AV:', err?.message);
      }
    }

    if (token !== this.playToken) return token;
    if (autoPlay) {
      this.playCommandAtMs = Date.now();
      this.explicitPauseRequestedForToken = 0;
    }
    this.activeEngineName = 'EXPO_AV_FALLBACK';
    await this.playWithExpoAv(trackMeta, token, { autoPlay, initialSeekSec });
    return token;
    } finally {
      if (token === this.playToken) {
        if (autoPlay) this.playCommandAtMs = Date.now();
        this.isSwitchingTrack = false;
      }
    }
  }

  async scheduleNativeStart(targetLocalMonoMs, startPosMs = 0) {
    if (!this.usingNativeOboe || !AirBeatsNative?.scheduleNativeSyncStart) return false;
    this.intendedPlaying = true;
    return AirBeatsNative.scheduleNativeSyncStart(targetLocalMonoMs, Math.max(0, startPosMs));
  }

  async playTrack(trackMeta) {
    return this._loadTrackInternal(trackMeta, { autoPlay: true, initialSeekSec: 0 });
  }

  async prepareTrack(trackMeta, { initialSeekSec = 0, preferLowLatencyLocal = false } = {}) {
    return this._loadTrackInternal(trackMeta, {
      autoPlay: false,
      initialSeekSec,
      preferLowLatencyLocal,
    });
  }

  async resumePrepared(expectedToken = null) {
    if (expectedToken !== null && expectedToken !== this.playToken) return false;
    this.explicitPauseRequestedForToken = 0;
    this.intendedPlaying = true;
    this.playCommandAtMs = Date.now();
    if (this.usingNativeOboe && AirBeatsNative?.scheduleNativeSyncStart && AirBeatsNative?.getMonotonicMs) {
      const nowM = await AirBeatsNative.getMonotonicMs();
      const tele = await AirBeatsNative.getNativeAudioTelemetry().catch(() => null);
      return AirBeatsNative.scheduleNativeSyncStart(nowM + 6, tele?.positionMs || 0);
    }
    if (this.usingRntp && rntp) {
      await rntp.play().catch(() => {});
      return true;
    }
    if (this.expoSound) {
      await this.expoSound.playAsync().catch(() => {});
      return true;
    }
    return false;
  }

  async setPlaybackRate(rate = 1.0) {
    const safeRate = Math.min(1.08, Math.max(0.92, Number(rate) || 1.0));
    if (this.usingNativeOboe && AirBeatsNative?.setNativeSyncRate) {
      await AirBeatsNative.setNativeSyncRate(safeRate).catch(() => {});
      return;
    }
    if (this.usingRntp && rntp && typeof rntp.setRate === 'function') {
      await rntp.setRate(safeRate).catch(() => {});
      return;
    }
    if (this.expoSound && typeof this.expoSound.setRateAsync === 'function') {
      await this.expoSound.setRateAsync(safeRate, true).catch(() => {});
    }
  }

  async setPlaying(shouldPlay) {
    const nextPlay = Boolean(shouldPlay);
    this.intendedPlaying = nextPlay;
    if (nextPlay) {
      this.explicitPauseRequestedForToken = 0;
      this.playCommandAtMs = Date.now();
    } else {
      this.explicitPauseRequestedForToken = this.playToken;
    }

    if (this.usingNativeOboe && AirBeatsNative) {
      if (nextPlay) {
        const nowM = await AirBeatsNative.getMonotonicMs();
        const tele = await AirBeatsNative.getNativeAudioTelemetry().catch(() => null);
        if (!tele?.isPlaying) {
          await AirBeatsNative.scheduleNativeSyncStart(nowM + 6, tele?.positionMs || 0);
        }
      } else {
        await AirBeatsNative.pauseNativeSync();
      }
      return nextPlay;
    }

    if (this.usingRntp && rntp) {
      if (nextPlay) {
        await rntp.play();
      } else {
        await rntp.pause();
      }
      return nextPlay;
    }

    if (!this.expoSound) return false;
    if (nextPlay) {
      await this.expoSound.playAsync();
    } else {
      await this.expoSound.pauseAsync();
    }
    return nextPlay;
  }

  async togglePlayPause(currentlyPlaying) {
    return this.setPlaying(!currentlyPlaying);
  }

  async seekToSeconds(seconds) {
    const clamped = Math.max(0, Number(seconds) || 0);
    if (this.usingNativeOboe && AirBeatsNative?.seekNativeSyncMs) {
      await AirBeatsNative.seekNativeSyncMs(clamped * 1000).catch(() => {});
      return;
    }
    if (this.usingRntp && rntp) {
      await rntp.seekTo(clamped);
      if (this.intendedPlaying) {
        rntp.play().catch(() => {});
      }
      return;
    }
    if (this.expoSound) {
      await this.expoSound.setStatusAsync({
        positionMillis: Math.round(clamped * 1000),
        shouldPlay: this.intendedPlaying,
      });
    }
  }

  async getProgress() {
    if (this.usingNativeOboe && AirBeatsNative?.getNativeAudioTelemetry) {
      try {
        const tele = await AirBeatsNative.getNativeAudioTelemetry();
        if (tele) {
          const dur = (tele.durationMs || 0) / 1000 || this.currentDurationSec;
          if (dur > 0) this.currentDurationSec = dur;
          this.activeEngineName = tele.engineName || this.activeEngineName;
          return {
            isPlaying: Boolean(tele.isPlaying),
            isBuffering: false,
            positionSec: (tele.positionMs || 0) / 1000,
            heardPositionSec: (tele.heardPositionMs || 0) / 1000,
            durationSec: dur,
            sampleEpochMs: tele.monotonicNowMs,
            outputLatencyMs: tele.outputLatencyMs,
            hwFramePosition: tele.hwFramePosition ?? null,
            hwTimestampMs: tele.hwTimestampMs ?? null,
            framesWritten: tele.framesWritten ?? null,
            engineName: this.activeEngineName,
            playbackRate: tele.playbackRate,
          };
        }
      } catch {
        // Ignore transient native read errors
      }
    }

    if (this.usingRntp && rntp && rntpModule) {
      try {
        const t0 = Date.now();
        const [progress, playbackState] = await Promise.all([
          rntp.getProgress(),
          rntp.getPlaybackState(),
        ]);
        const t1 = Date.now();
        const { State } = rntpModule;
        const st = playbackState?.state;
        const isBuffering = st === State.Buffering || st === State.Loading || st === State.Ready;
        const arming = this.isWithinPlayArmWindow(this.playToken);
        const isPlaying = st === State.Playing || arming || (isBuffering && this.intendedPlaying);
        if (st === State.Playing) {
          this.hasConfirmedPlayingForToken = this.playToken;
        }
        const dur = Math.max(progress?.duration || 0, this.currentDurationSec || 0);
        if (dur > 0) this.currentDurationSec = dur;
        return {
          isPlaying,
          isBuffering,
          positionSec: progress?.position || 0,
          durationSec: dur,
          sampleEpochMs: Math.round((t0 + t1) / 2),
        };
      } catch {
        return {
          isPlaying: this.intendedPlaying,
          isBuffering: false,
          positionSec: 0,
          durationSec: this.currentDurationSec,
          sampleEpochMs: Date.now(),
        };
      }
    }

    if (this.expoSound) {
      try {
        const t0 = Date.now();
        const status = await this.expoSound.getStatusAsync();
        const t1 = Date.now();
        if (status.isLoaded) {
          const dur = (status.durationMillis || 0) / 1000 || this.currentDurationSec;
          const arming = this.isWithinPlayArmWindow(this.playToken);
          if (status.isPlaying) {
            this.hasConfirmedPlayingForToken = this.playToken;
          }
          return {
            isPlaying: Boolean(status.isPlaying || arming || (status.isBuffering && this.intendedPlaying)),
            isBuffering: Boolean((status.isBuffering && !status.isPlaying) || (arming && !status.isPlaying)),
            positionSec: (status.positionMillis || 0) / 1000,
            durationSec: dur,
            sampleEpochMs: Math.round((t0 + t1) / 2),
          };
        }
      } catch {
        // Ignore unloaded sound poll
      }
    }

    return {
      isPlaying: false,
      isBuffering: false,
      positionSec: 0,
      durationSec: this.currentDurationSec,
      sampleEpochMs: Date.now(),
    };
  }

  async stop() {
    this.playToken += 1;
    this.intendedPlaying = false;
    this.explicitPauseRequestedForToken = this.playToken;
    this.playCommandAtMs = 0;
    await this.stopNativeEngine();
    if (this.usingRntp && rntp) {
      await rntp.reset().catch(() => {});
    }
    await this.unloadExpoSound();
  }
}

export const audioManager = new BackgroundAudioManager();
