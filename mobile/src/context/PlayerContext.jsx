import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { musicApi } from '../api/musicApi';
import { useLocation } from './LocationContext';
import { audioManager } from '../services/audioManager';
import { SYNC_CONFIG } from '../config/syncConfig';
import { resolveActiveGenreSpec } from '../core/genreRegistry';
import { groupSyncService } from '../services/groupSyncService';
import { listeningHistoryStore } from '../services/listeningHistoryStore';
import { lyricsService } from '../services/lyricsService';
import { networkHealthService } from '../services/networkHealthService';
import { offlineDownloadManager } from '../services/offlineDownloadManager';
import { extractPrimaryArtist, getBaseSongKey } from '../services/openCatalogService';
import { mediaSafety } from '../utils/mediaSafety';
import {
  areTitlesDuplicateOrVariant,
  evaluateGenrePurity,
  inferTrackMood,
  languagesStrictlyMatch,
} from '../utils/trackIntelligence';

const PlayerContext = createContext(null);
const PlayerProgressContext = createContext({ positionSec: 0, durationSec: 0, isBuffering: false });
export const REPEAT_MODES = ['off', 'all', 'one'];

export function PlayerProvider({ children }) {
  const { location } = useLocation();
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [recentTracks, setRecentTracks] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off');
  const [activeQueueGenreLabel, setActiveQueueGenreLabel] = useState(null);
  const [grantedQualityKbps, setGrantedQualityKbps] = useState(320);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [isOfflineQueue, setIsOfflineQueue] = useState(false);
  const [offlineQueueFinished, setOfflineQueueFinished] = useState(false);

  const [progressState, setProgressState] = useState({
    positionSec: 0,
    durationSec: 0,
    isBuffering: false,
  });

  const queueRef = useRef([]);
  const originalQueueOrderRef = useRef([]);
  const shuffleEnabledRef = useRef(false);
  const repeatModeRef = useRef('off');
  const offlineQueueRef = useRef(false);
  const currentIndexRef = useRef(-1);
  const locationRef = useRef(location);
  const recentTracksRef = useRef([]);
  const isPlayingRef = useRef(false);
  const progressRef = useRef(progressState);
  const playRequestSeqRef = useRef(0);
  const lastSeekTsRef = useRef(0);
  const lastPlayIntentTsRef = useRef(0);
  const lastExplicitPauseTsRef = useRef(0);
  const startTrackAtIndexRef = useRef(null);

  locationRef.current = location;
  recentTracksRef.current = recentTracks;
  isPlayingRef.current = isPlaying;
  shuffleEnabledRef.current = shuffleEnabled;
  repeatModeRef.current = repeatMode;
  progressRef.current = progressState;

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const currentTrackRef = useRef(null);
  currentTrackRef.current = currentTrack;

  const prefetchedSmartNextRef = useRef({ forTrackId: null, nextTrack: null });
  const activeQueueContextRef = useRef(null);
  const syncScheduleTimerRef = useRef(null);

  const clearSyncScheduleTimer = useCallback(() => {
    if (syncScheduleTimerRef.current) {
      clearTimeout(syncScheduleTimerRef.current);
      syncScheduleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    listeningHistoryStore.load().then(setRecentTracks).catch(() => {});
    return () => {
      clearSyncScheduleTimer();
    };
  }, [clearSyncScheduleTimer]);

  const prefetchNextTrack = useCallback((list, index, reqSeq) => {
    if (offlineQueueRef.current) return;
    const candidate = list?.[index + 1];
    if (candidate?.playbackUrl) {
      const localAvailable = offlineDownloadManager.getLocalUriSync(candidate);
      if (!localAvailable && !networkHealthService.shouldPrefetchRemoteAudio() && groupSyncService.status !== 'HOSTING') {
        return;
      }
      musicApi
        .getStreamAccess(candidate)
        .then((res) => {
          if (groupSyncService.status === 'HOSTING' && res?.streamUrl) {
            groupSyncService.broadcastHostPrefetch({ ...candidate, playbackUrl: res.streamUrl });
          }
        })
        .catch(() => {});
      return;
    }

    const current = list?.[index];
    if (!current || groupSyncService.status === 'CONNECTED') return;
    if (networkHealthService.isOffline) return;

    const recentTitles = recentTracksRef.current.map((t) => t.title).filter(Boolean);
    const excluded = new Set([current.title, getBaseSongKey(current.title), ...recentTitles].filter(Boolean));
    const genreCtx = activeQueueContextRef.current;
    const activeSpec = resolveActiveGenreSpec(genreCtx || current);
    musicApi
      .findRelatedNextTrack(current, excluded, locationRef.current, { genreContext: genreCtx })
      .then((related) => {
        if (!related || reqSeq !== playRequestSeqRef.current) return;
        if (areTitlesDuplicateOrVariant(related.title, current.title, recentTitles)) return;
        if (!languagesStrictlyMatch(current, related)) return;
        if (activeSpec && !evaluateGenrePurity(related, activeSpec).allowed) return;
        prefetchedSmartNextRef.current = { forTrackId: String(current.id), nextTrack: related };
        if (related.playbackUrl) {
          musicApi
            .getStreamAccess(related)
            .then((res) => {
              if (groupSyncService.status === 'HOSTING' && res?.streamUrl) {
                groupSyncService.broadcastHostPrefetch({ ...related, playbackUrl: res.streamUrl });
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const preparedLocalRef = useRef({ trackId: null, localUri: null, loadToken: null });

  const startTrackAtIndex = useCallback(
    async (
      list,
      index,
      { fromRemoteSync = false, initialSeekSec = 0, shouldPlay = true, preparedDelayMs = 0, overrideUrl = null, _failCount = 0 } = {}
    ) => {
      const target = list[index];
      if (!target) return;

      clearSyncScheduleTimer();
      playRequestSeqRef.current += 1;
      const reqSeq = playRequestSeqRef.current;
      if (shouldPlay) {
        lastPlayIntentTsRef.current = Date.now();
      } else {
        lastExplicitPauseTsRef.current = Date.now();
      }

      queueRef.current = list;
      currentIndexRef.current = index;
      setQueue(list);
      setCurrentIndex(index);
      setIsPlaying(shouldPlay);
      setOfflineQueueFinished(false);
      setProgressState({
        positionSec: initialSeekSec,
        durationSec: (target.durationMs || 0) / 1000,
        isBuffering: true,
      });

      let markedRemoteActive = false;
      try {
        const access = overrideUrl
          ? { streamUrl: overrideUrl, isLocalOffline: String(overrideUrl).startsWith('file://') }
          : await musicApi.getStreamAccess(target, { offlineOnly: offlineQueueRef.current });
        const resolvedUrl = access.streamUrl;
        if (reqSeq !== playRequestSeqRef.current) return;

        if (!access.isLocalOffline) {
          networkHealthService.setRemotePlaybackActive(true);
          markedRemoteActive = true;
        }

        setGrantedQualityKbps(target.audioQualityKbps || 320);

        const hasConnectedPeers =
          !fromRemoteSync &&
          groupSyncService.status === 'HOSTING' &&
          groupSyncService.connectedPeers.size > 0;

        if (hasConnectedPeers) {
          // Hold playback until all non-error session devices reach 100% locally cached & Ready to Sync
          setIsPlaying(false);
          await groupSyncService.stageHostTrack(
            { ...target, playbackUrl: resolvedUrl },
            async (localUri, targetStartEpochMs) => {
              if (reqSeq !== playRequestSeqRef.current) return;
              let loadToken =
                preparedLocalRef.current?.trackId === String(target.id)
                  ? preparedLocalRef.current.loadToken
                  : null;

              if (!loadToken) {
                const audioPayload = {
                  id: target.id,
                  title: target.title,
                  artist: target.artistName,
                  album: target.albumName,
                  artwork: target.albumArtUrl,
                  url: localUri || resolvedUrl,
                  fallbackUrl: resolvedUrl,
                  durationMs: target.durationMs,
                };
                loadToken = await audioManager.prepareTrack(audioPayload, {
                  initialSeekSec: 0,
                  preferLowLatencyLocal: true,
                });
                if (reqSeq !== playRequestSeqRef.current) return;
              }

              const totalLatMs = groupSyncService.outputLatency?.getTotalOutputLatencyMs?.() || 0;
              const localStartMonoMs = targetStartEpochMs - totalLatMs;
              const nowMonoMs = groupSyncService.clockSync.getLocalMonotonicMs();
              const waitMs = Math.max(0, localStartMonoMs - nowMonoMs);

              const markPlayingHistory = async () => {
                setIsPlaying(true);
                prefetchNextTrack(list, index, reqSeq);
                const updatedHistory = await listeningHistoryStore.record(target);
                setRecentTracks([...updatedHistory]);
              };

              if (audioManager.usingNativeOboe) {
                const scheduledOk = await audioManager.scheduleNativeStart(localStartMonoMs, 0);
                if (scheduledOk) {
                  syncScheduleTimerRef.current = setTimeout(() => {
                    if (reqSeq === playRequestSeqRef.current) {
                      markPlayingHistory().catch(() => {});
                    }
                  }, waitMs);
                  return;
                }
              }

              const beginPlay = async () => {
                if (reqSeq !== playRequestSeqRef.current) return;
                const overrunMs = groupSyncService.clockSync.getLocalMonotonicMs() - localStartMonoMs;
                if (overrunMs > 20) {
                  lastSeekTsRef.current = Date.now();
                  await audioManager.seekToSeconds(overrunMs / 1000).catch(() => {});
                }
                await audioManager.resumePrepared(loadToken).catch(() => {});
                await markPlayingHistory();
              };

              if (waitMs <= 10) {
                await beginPlay();
              } else {
                syncScheduleTimerRef.current = setTimeout(() => {
                  beginPlay().catch(() => {});
                }, Math.max(0, waitMs - 6));
              }
            }
          );
          return;
        }

        const audioPayload = {
          id: target.id,
          title: target.title,
          artist: target.artistName,
          album: target.albumName,
          artwork: target.albumArtUrl,
          url: resolvedUrl,
          durationMs: target.durationMs,
        };

        if (shouldPlay && preparedDelayMs > 45) {
          const wakeAtMs = Date.now() + preparedDelayMs;
          const loadToken = await audioManager.prepareTrack(audioPayload, { initialSeekSec });
          if (reqSeq !== playRequestSeqRef.current) return;

          const remainingMs = wakeAtMs - Date.now();
          if (remainingMs <= 12) {
            await audioManager.resumePrepared(loadToken);
          } else {
            syncScheduleTimerRef.current = setTimeout(() => {
              if (reqSeq === playRequestSeqRef.current) {
                audioManager.resumePrepared(loadToken).catch(() => {});
              }
            }, remainingMs);
          }
        } else {
          await audioManager.playTrack(audioPayload);
          if (reqSeq !== playRequestSeqRef.current) return;

          if (initialSeekSec > 0.5) {
            lastSeekTsRef.current = Date.now();
            await audioManager.seekToSeconds(initialSeekSec);
          }
          if (!shouldPlay) {
            await audioManager.setPlaying(false);
            setIsPlaying(false);
          } else {
            lastPlayIntentTsRef.current = Date.now();
          }
        }

        prefetchNextTrack(list, index, reqSeq);
        if (!hasConnectedPeers && groupSyncService.status === 'HOSTING') {
          groupSyncService.notifyHostSoloTrackPlaying(target).catch(() => {});
        }
        if (!networkHealthService.isOffline) {
          const isDl = Boolean(offlineDownloadManager.getLocalUriSync(target));
          lyricsService.prefetchForTrack(target, { pinOffline: isDl }).catch(() => {});
        }

        const updatedHistory = await listeningHistoryStore.record(target);
        setRecentTracks([...updatedHistory]);
      } catch (err) {
        if (reqSeq !== playRequestSeqRef.current) return;
        // Deterministic resilience across downloaded/playlist queues: if one queued track cannot play,
        // advance cleanly to the next valid queued item instead of stopping playback early after 2-3 songs.
        if (!fromRemoteSync && list.length > 1 && _failCount < Math.min(list.length - 1, 6)) {
          await offlineDownloadManager.init().catch(() => {});
          for (let offset = 1; offset < list.length; offset += 1) {
            const nextIdx = index + offset;
            if (nextIdx >= list.length) break;
            const cand = list[nextIdx];
            if (!cand) continue;
            const localUri =
              offlineDownloadManager.getLocalUriSync(cand) ||
              (await offlineDownloadManager.getVerifiedLocalUri(cand).catch(() => null));
            if (localUri || (!offlineQueueRef.current && !networkHealthService.isOffline)) {
              await startTrackAtIndexRef.current?.(list, nextIdx, {
                fromRemoteSync: false,
                initialSeekSec: 0,
                shouldPlay,
                _failCount: _failCount + 1,
              });
              return;
            }
          }
        }
        setIsPlaying(false);
        setProgressState((prev) => ({ ...prev, isBuffering: false }));
        if (!fromRemoteSync && !groupSyncService.isListenerSyncLocked?.()) {
          const msg = err.response?.data?.message || err.message || 'Unable to stream this track.';
          Alert.alert('Playback Error', msg);
        }
      } finally {
        if (markedRemoteActive) {
          networkHealthService.setRemotePlaybackActive(false);
        }
      }
    },
    [clearSyncScheduleTimer, prefetchNextTrack]
  );

  startTrackAtIndexRef.current = startTrackAtIndex;

  const handleSmartAutoNext = useCallback(async () => {
    // When connected as Hotspot Wi-Fi sync client, let the Host lead track progression
    if (groupSyncService.isListenerSyncLocked?.() || groupSyncService.status === 'CONNECTED') {
      setIsPlaying(false);
      return;
    }

    // Strict Offline-to-Online Boundary: never auto-switch to online streaming from an offline queue
    if (offlineQueueRef.current) {
      await audioManager.setPlaying(false).catch(() => {});
      setIsPlaying(false);
      setOfflineQueueFinished(true);
      return;
    }

    const q = queueRef.current;
    const finishedIdx = currentIndexRef.current;
    const finishedTrack = q[finishedIdx];
    if (!finishedTrack) {
      setIsPlaying(false);
      return;
    }

    const finishedBase = getBaseSongKey(finishedTrack.title);
    const finishedArtist = extractPrimaryArtist(finishedTrack.artistName).toLowerCase();
    const finishedMood = inferTrackMood(finishedTrack).toLowerCase();
    const finishedGenre = String(finishedTrack.genre || '').toLowerCase();
    const recentTitles = recentTracksRef.current.map((t) => t.title).filter(Boolean);
    const recentBaseSet = new Set(recentTracksRef.current.map((t) => getBaseSongKey(t.title)));

    // 1. Scan remaining queue strictly keeping the exact same language & excluding duplicate titles/remixes
    const remaining = q
      .map((item, idx) => ({ item, idx }))
      .filter(({ item, idx }) => {
        if (idx <= finishedIdx) return false;
        if (areTitlesDuplicateOrVariant(item.title, finishedTrack.title, recentTitles)) return false;
        if (mediaSafety.hasUnoriginalModifier(item.title, '')) return false;
        return languagesStrictlyMatch(finishedTrack, item);
      });

    const rankedRemaining = remaining
      .map(({ item, idx }) => {
        let s = Math.min(40, Math.round((item.popularityScore || 50) / 2));
        if (finishedArtist && finishedArtist !== 'unknown artist' && (item.artistName || '').toLowerCase().includes(finishedArtist)) {
          s += 120;
        }
        const candGenre = String(item.genre || '').toLowerCase();
        if (finishedGenre && candGenre && (candGenre.includes(finishedGenre) || finishedGenre.includes(candGenre))) {
          s += 65;
        }
        if (inferTrackMood(item).toLowerCase() === finishedMood) s += 55;
        return { item, idx, score: s };
      })
      .sort((a, b) => b.score - a.score);

    if (rankedRemaining.length > 0) {
      await startTrackAtIndexRef.current?.(q, rankedRemaining[0].idx);
      return;
    }

    const pre = prefetchedSmartNextRef.current;
    const activeSpec = resolveActiveGenreSpec(activeQueueContextRef.current || finishedTrack);
    if (
      pre?.forTrackId === String(finishedTrack.id) &&
      pre?.nextTrack &&
      !areTitlesDuplicateOrVariant(pre.nextTrack.title, finishedTrack.title, recentTitles) &&
      languagesStrictlyMatch(finishedTrack, pre.nextTrack) &&
      (!activeSpec || evaluateGenrePurity(pre.nextTrack, activeSpec).allowed)
    ) {
      prefetchedSmartNextRef.current = { forTrackId: null, nextTrack: null };
      const nextQueue = [...q, pre.nextTrack];
      await startTrackAtIndexRef.current?.(nextQueue, nextQueue.length - 1);
      return;
    }

    // 3. Fetch closely related song strictly matching active genre (if any) & exact same language
    try {
      const excluded = new Set([finishedTrack.title, finishedBase, ...recentTitles, ...recentBaseSet].filter(Boolean));
      const related = await musicApi.findRelatedNextTrack(
        finishedTrack,
        excluded,
        locationRef.current,
        { genreContext: activeQueueContextRef.current }
      );
      if (
        related &&
        !areTitlesDuplicateOrVariant(related.title, finishedTrack.title, recentTitles) &&
        languagesStrictlyMatch(finishedTrack, related) &&
        (!activeSpec || evaluateGenrePurity(related, activeSpec).allowed)
      ) {
        const nextQueue = [...q, related];
        await startTrackAtIndexRef.current?.(nextQueue, nextQueue.length - 1);
        return;
      }
    } catch {
      // Stop cleanly if offline and no same-language match exists
    }

    setIsPlaying(false);
  }, []);

  const advanceToNextTrack = useCallback(async () => {
    if (groupSyncService.isListenerSyncLocked?.() || groupSyncService.status === 'CONNECTED') {
      setIsPlaying(false);
      return;
    }
    const q = queueRef.current;
    const curIdx = currentIndexRef.current;
    const mode = repeatModeRef.current;

    if (mode === 'one' && curIdx >= 0 && curIdx < q.length) {
      lastSeekTsRef.current = Date.now();
      lastPlayIntentTsRef.current = Date.now();
      setOfflineQueueFinished(false);
      setIsPlaying(true);
      setProgressState((prev) => ({ ...prev, positionSec: 0, isBuffering: false }));
      const replayed = await audioManager.replayFromStart().catch(() => false);
      if (!replayed) {
        await startTrackAtIndexRef.current?.(q, curIdx, { initialSeekSec: 0, shouldPlay: true });
      }
      return;
    }

    // Strict deterministic sequential order through queued playlists / Downloads / upcoming tracks
    if (curIdx >= 0 && curIdx + 1 < q.length) {
      await startTrackAtIndexRef.current?.(q, curIdx + 1);
      return;
    }

    if (mode === 'all' && q.length > 0) {
      await startTrackAtIndexRef.current?.(q, 0, { initialSeekSec: 0, shouldPlay: true });
      return;
    }

    if (offlineQueueRef.current) {
      await audioManager.setPlaying(false).catch(() => {});
      setIsPlaying(false);
      setOfflineQueueFinished(true);
      return;
    }

    await handleSmartAutoNext();
  }, [handleSmartAutoNext]);

  const lastSyncLockAlertTsRef = useRef(0);
  const guardListenerManualAction = useCallback(() => {
    if (!groupSyncService.isListenerSyncLocked?.()) return false;
    const now = Date.now();
    if (now - lastSyncLockAlertTsRef.current > 1600) {
      lastSyncLockAlertTsRef.current = now;
      Alert.alert(
        'Synced to Host',
        'Playback is controlled by the Host during Group Sync. Leave the session to play tracks manually.'
      );
    }
    return true;
  }, []);

  const skipNext = useCallback(async () => {
    if (guardListenerManualAction()) return;
    const q = queueRef.current;
    if (q.length === 0) return;
    if (currentIndexRef.current + 1 < q.length) {
      await startTrackAtIndexRef.current?.(q, currentIndexRef.current + 1);
      return;
    }
    if (repeatModeRef.current === 'all') {
      await startTrackAtIndexRef.current?.(q, 0);
      return;
    }
    if (offlineQueueRef.current) {
      await audioManager.setPlaying(false).catch(() => {});
      setIsPlaying(false);
      setOfflineQueueFinished(true);
      return;
    }
    await handleSmartAutoNext();
  }, [guardListenerManualAction, handleSmartAutoNext]);

  const replayOfflineQueue = useCallback(async () => {
    const q = queueRef.current;
    if (q.length === 0) return;
    setOfflineQueueFinished(false);
    offlineQueueRef.current = true;
    setIsOfflineQueue(true);
    await startTrackAtIndexRef.current?.(q, 0, { initialSeekSec: 0, shouldPlay: true });
  }, []);

  const switchOfflineQueueToOnline = useCallback(async () => {
    offlineQueueRef.current = false;
    setIsOfflineQueue(false);
    setOfflineQueueFinished(false);
    await networkHealthService.refreshConnectivity({ force: true }).catch(() => {});
    if (networkHealthService.isOffline) {
      Alert.alert(
        'Still Offline',
        'No internet connection detected. Connect to Wi-Fi or mobile data to switch to online streaming.'
      );
      offlineQueueRef.current = true;
      setIsOfflineQueue(true);
      return;
    }
    await handleSmartAutoNext();
  }, [handleSmartAutoNext]);

  const skipPrevious = useCallback(async () => {
    if (guardListenerManualAction()) return;
    const q = queueRef.current;
    if (q.length === 0) return;
    const prevIdx = (currentIndexRef.current - 1 + q.length) % q.length;
    await startTrackAtIndexRef.current?.(q, prevIdx);
  }, [guardListenerManualAction]);

  // Connect PlayerContext to Hotspot + Wi-Fi Multi-Device Sync Engine
  useEffect(() => {
    groupSyncService.setPlayerAdapter({
      getCurrentPlaybackState: () => ({
        track: currentTrackRef.current,
        isPlaying: isPlayingRef.current,
        positionSec: progressRef.current.positionSec,
        isBuffering: progressRef.current.isBuffering,
      }),
      getLivePlaybackState: async () => {
        const live = await audioManager.getProgress();
        return {
          track: currentTrackRef.current,
          isPlaying: live.isPlaying,
          positionSec: live.positionSec,
          isBuffering: live.isBuffering,
          sampleEpochMs: live.sampleEpochMs || groupSyncService.clockSync.getLocalMonotonicMs(),
          outputLatencyMs: live.outputLatencyMs,
          engineName: live.engineName || audioManager.getActiveEngineName(),
        };
      },
      onSyncStartTestHost: async (testTrack) => {
        playRequestSeqRef.current += 1;
        const reqSeq = playRequestSeqRef.current;
        queueRef.current = [testTrack];
        currentIndexRef.current = 0;
        currentTrackRef.current = testTrack;
        setQueue([testTrack]);
        setCurrentIndex(0);
        setIsPlaying(false);
        setGrantedQualityKbps(1411);
        setProgressState({
          positionSec: 0,
          durationSec: (testTrack.durationMs || 20000) / 1000,
          isBuffering: false,
        });

        await groupSyncService.stageHostTrack(testTrack, async (_uri, targetStartEpochMs) => {
          if (reqSeq !== playRequestSeqRef.current) return;
          const totalLatMs = groupSyncService.outputLatency?.getTotalOutputLatencyMs?.() || 0;
          const localStartMonoMs = targetStartEpochMs - totalLatMs;
          const nowMonoMs = groupSyncService.clockSync.getLocalMonotonicMs();
          const waitMs = Math.max(0, localStartMonoMs - nowMonoMs);

          if (audioManager.usingNativeOboe) {
            await audioManager.scheduleNativeStart(localStartMonoMs, 0);
            syncScheduleTimerRef.current = setTimeout(() => {
              if (reqSeq === playRequestSeqRef.current) setIsPlaying(true);
            }, waitMs);
          } else {
            syncScheduleTimerRef.current = setTimeout(() => {
              if (reqSeq === playRequestSeqRef.current) {
                setIsPlaying(true);
                audioManager.resumePrepared(preparedLocalRef.current?.loadToken).catch(() => {});
              }
            }, Math.max(0, waitMs - 6));
          }
        });
      },
      onSyncPrepareLocalTrack: async (track, localUri, { role = 'CLIENT' } = {}) => {
        if (!track || !localUri) return;
        clearSyncScheduleTimer();
        if (role === 'CLIENT') {
          playRequestSeqRef.current += 1;
          queueRef.current = [track];
          currentIndexRef.current = 0;
          setQueue([track]);
          setCurrentIndex(0);
          setIsPlaying(false);
          setProgressState({
            positionSec: 0,
            durationSec: (track.durationMs || 0) / 1000,
            isBuffering: false,
          });
        }
        const reqSeq = playRequestSeqRef.current;

        const loadToken = await audioManager.prepareTrack(
          {
            id: track.id,
            title: track.title,
            artist: track.artistName,
            album: track.albumName,
            artwork: track.albumArtUrl,
            url: localUri,
            fallbackUrl: track.playbackUrl || null,
            durationMs: track.durationMs,
          },
          { initialSeekSec: 0, preferLowLatencyLocal: true }
        );
        if (reqSeq !== playRequestSeqRef.current) return;
        preparedLocalRef.current = {
          trackId: String(track.id),
          localUri,
          loadToken,
        };
      },
      onSyncStartCachedTrack: async (track, localUri, startSec, delayMs, startPlan = null) => {
        const pre = preparedLocalRef.current;
        const waitMs = Math.max(0, Number(delayMs) || 0);
        const durSec = track?.durationMs ? Number(track.durationMs) / 1000 : 0;
        const boundedStartSec =
          durSec > 0.8 ? Math.min(Math.max(0, Number(startSec) || 0), durSec - 0.5) : Math.max(0, Number(startSec) || 0);

        if (pre?.trackId === String(track.id)) {
          const reqSeq = playRequestSeqRef.current;
          const clampSeekSec = (rawSec) =>
            durSec > 0.8 ? Math.min(Math.max(0, rawSec), durSec - 0.5) : Math.max(0, rawSec);

          const isLateCatchUp = startPlan?.mode === 'LATE_CATCHUP_SEEK';
          const evalBaseMs = Number.isFinite(startPlan?.evalLocalMs)
            ? startPlan.evalLocalMs
            : Number.isFinite(startPlan?.armMonoMs)
              ? startPlan.armMonoMs - 6
              : groupSyncService.clockSync.getLocalMonotonicMs();

          if (audioManager.usingNativeOboe) {
            const nowM = groupSyncService.clockSync.getLocalMonotonicMs();
            const nativeTargetMonoMs = isLateCatchUp
              ? nowM + 20
              : Number.isFinite(startPlan?.armMonoMs)
                ? startPlan.armMonoMs
                : startPlan?.targetLocalStartEpochMs;
            if (Number.isFinite(nativeTargetMonoMs)) {
              const elapsedSinceEvalSec = isLateCatchUp
                ? Math.max(0, (nativeTargetMonoMs - evalBaseMs) / 1000)
                : 0;
              const startPosMs = Math.max(0, clampSeekSec(boundedStartSec + elapsedSinceEvalSec) * 1000);
              const nativeWaitMs = Math.max(0, nativeTargetMonoMs - nowM);
              const scheduledOk = await audioManager.scheduleNativeStart(nativeTargetMonoMs, startPosMs);
              if (scheduledOk) {
                clearSyncScheduleTimer();
                syncScheduleTimerRef.current = setTimeout(async () => {
                  if (reqSeq !== playRequestSeqRef.current) return;
                  setIsPlaying(true);
                  if (track.externalSource !== 'TEST_IMPULSE') {
                    const updatedHistory = await listeningHistoryStore.record(track);
                    setRecentTracks([...updatedHistory]);
                  }
                }, nativeWaitMs);
                return;
              }
            }
          }

          const runResume = async () => {
            if (reqSeq !== playRequestSeqRef.current) return;
            if (isLateCatchUp) {
              const leadMs = Math.max(60, Number(SYNC_CONFIG.lateCatchUpExpoLeadMs) || 120);
              const targetResumeMono = groupSyncService.clockSync.getLocalMonotonicMs() + leadMs;
              const liveSeekSec = clampSeekSec(
                boundedStartSec + Math.max(0, (targetResumeMono - evalBaseMs) / 1000)
              );
              if (liveSeekSec > 0.12) {
                lastSeekTsRef.current = Date.now();
                await audioManager.seekToSeconds(liveSeekSec).catch(() => {});
              }
              const remMs =
                targetResumeMono - groupSyncService.clockSync.getLocalMonotonicMs() - 6;
              if (remMs > 8) {
                await new Promise((r) => setTimeout(r, remMs));
              }
            } else if (boundedStartSec > 0.12) {
              lastSeekTsRef.current = Date.now();
              await audioManager.seekToSeconds(boundedStartSec).catch(() => {});
            }
            if (reqSeq !== playRequestSeqRef.current) return;
            setIsPlaying(true);
            await audioManager.resumePrepared(pre.loadToken).catch(() => {});
            if (track.externalSource !== 'TEST_IMPULSE') {
              const updatedHistory = await listeningHistoryStore.record(track);
              setRecentTracks([...updatedHistory]);
            }
          };
          if (waitMs <= 10 || isLateCatchUp) {
            await runResume();
          } else {
            clearSyncScheduleTimer();
            syncScheduleTimerRef.current = setTimeout(() => {
              runResume().catch(() => {});
            }, waitMs);
          }
          return;
        }

        await startTrackAtIndexRef.current?.([track], 0, {
          fromRemoteSync: true,
          initialSeekSec: boundedStartSec,
          shouldPlay: true,
          preparedDelayMs: waitMs,
          overrideUrl: localUri,
        });
      },
      onSyncPlayTrack: async (track, seekSec, playNow) => {
        await startTrackAtIndexRef.current?.([track], 0, {
          fromRemoteSync: true,
          initialSeekSec: seekSec || 0,
          shouldPlay: Boolean(playNow),
        });
      },
      onSyncPrepareAndStart: async (track, seekSec, delayMs) => {
        await startTrackAtIndexRef.current?.([track], 0, {
          fromRemoteSync: true,
          initialSeekSec: seekSec || 0,
          shouldPlay: true,
          preparedDelayMs: Math.max(0, Number(delayMs) || 0),
        });
      },
      onSyncPrefetch: (track) => {
        if (track?.playbackUrl) {
          musicApi.getStreamAccess(track).catch(() => {});
        }
      },
      onSyncSetPlaying: async (shouldPlay) => {
        if (!shouldPlay) clearSyncScheduleTimer();
        const nextState = await audioManager.setPlaying(Boolean(shouldPlay));
        setIsPlaying(Boolean(nextState));
      },
      onSyncScheduleResume: async ({ seekSec = 0, armMonoMs = null, delayMs = 0 } = {}) => {
        clearSyncScheduleTimer();
        const reqSeq = playRequestSeqRef.current;
        if (audioManager.usingNativeOboe && Number.isFinite(armMonoMs)) {
          const wait = Math.max(0, Math.round(Number(delayMs) || 0));
          const ok = await audioManager.scheduleNativeStart(armMonoMs, Math.max(0, seekSec * 1000));
          if (ok) {
            syncScheduleTimerRef.current = setTimeout(() => {
              if (reqSeq === playRequestSeqRef.current) setIsPlaying(true);
            }, wait);
            return;
          }
        }
        const wait = Math.max(0, Math.round(Number(delayMs) || 0));
        if (seekSec > 0.05) {
          lastSeekTsRef.current = Date.now();
          await audioManager.seekToSeconds(seekSec).catch(() => {});
        }
        syncScheduleTimerRef.current = setTimeout(async () => {
          if (reqSeq !== playRequestSeqRef.current) return;
          const nextState = await audioManager.setPlaying(true).catch(() => false);
          setIsPlaying(Boolean(nextState));
        }, wait);
      },
      onSyncSchedulePause: async ({ seekSec = null, delayMs = 0 } = {}) => {
        clearSyncScheduleTimer();
        const reqSeq = playRequestSeqRef.current;
        const wait = Math.max(0, Math.round(Number(delayMs) || 0));
        const runPause = async () => {
          if (reqSeq !== playRequestSeqRef.current) return;
          await audioManager.setPlaying(false).catch(() => {});
          setIsPlaying(false);
          if (Number.isFinite(Number(seekSec))) {
            lastSeekTsRef.current = Date.now();
            setProgressState((prev) => ({ ...prev, positionSec: Number(seekSec) }));
            await audioManager.seekToSeconds(Number(seekSec)).catch(() => {});
          }
        };
        if (wait <= 6) {
          await runPause();
        } else {
          syncScheduleTimerRef.current = setTimeout(() => {
            runPause().catch(() => {});
          }, wait);
        }
      },
      onSyncScheduleSeek: async ({ seekSec = 0, isPlaying: shouldPlay = false, armMonoMs = null, delayMs = 0 } = {}) => {
        clearSyncScheduleTimer();
        const reqSeq = playRequestSeqRef.current;
        const targetSec = Math.max(0, Number(seekSec) || 0);
        if (shouldPlay && audioManager.usingNativeOboe && Number.isFinite(armMonoMs)) {
          const ok = await audioManager.scheduleNativeStart(armMonoMs, targetSec * 1000);
          if (ok) {
            lastSeekTsRef.current = Date.now();
            setProgressState((prev) => ({ ...prev, positionSec: targetSec }));
            syncScheduleTimerRef.current = setTimeout(() => {
              if (reqSeq === playRequestSeqRef.current) setIsPlaying(true);
            }, Math.max(0, Math.round(Number(delayMs) || 0)));
            return;
          }
        }
        const wait = Math.max(0, Math.round(Number(delayMs) || 0));
        const runSeek = async () => {
          if (reqSeq !== playRequestSeqRef.current) return;
          lastSeekTsRef.current = Date.now();
          setProgressState((prev) => ({ ...prev, positionSec: targetSec }));
          await audioManager.seekToSeconds(targetSec).catch(() => {});
        };
        if (wait <= 6) {
          await runSeek();
        } else {
          syncScheduleTimerRef.current = setTimeout(() => {
            runSeek().catch(() => {});
          }, wait);
        }
      },
      onSyncSeek: async (seekSec) => {
        lastSeekTsRef.current = Date.now();
        setProgressState((prev) => ({ ...prev, positionSec: seekSec }));
        await audioManager.seekToSeconds(seekSec);
      },
      onSyncRateAdjust: async (rate) => {
        await audioManager.setPlaybackRate(rate);
      },
    });
  }, [clearSyncScheduleTimer]);

  useEffect(() => {
    audioManager.setCallbacks({
      onStatusChange: (status) => {
        if (typeof status.isPlaying === 'boolean') {
          const inPlayStartupGuard =
            !status.didJustFinish &&
            status.isPlaying === false &&
            lastPlayIntentTsRef.current > lastExplicitPauseTsRef.current &&
            (audioManager.isWithinPlayArmWindow?.() || Date.now() - lastPlayIntentTsRef.current < 2200);
          if (!inPlayStartupGuard) {
            setIsPlaying(status.isPlaying);
          }
        }
        const recentlySeeked = Date.now() - lastSeekTsRef.current < 750;
        setProgressState((prev) => ({
          positionSec:
            !recentlySeeked && typeof status.positionSec === 'number'
              ? status.positionSec
              : prev.positionSec,
          durationSec:
            typeof status.durationSec === 'number' && status.durationSec > 0
              ? status.durationSec
              : prev.durationSec,
          isBuffering: Boolean(status.isBuffering),
        }));

        if (status.error && !groupSyncService.isListenerSyncLocked?.()) {
          Alert.alert('Playback Error', status.error);
        }

        if (status.didJustFinish) {
          advanceToNextTrack();
        }
      },
      onRemoteNext: () => {
        skipNext();
      },
      onRemotePrevious: () => {
        skipPrevious();
      },
    });
  }, [advanceToNextTrack, skipNext, skipPrevious]);

  useEffect(() => {
    if (!currentTrack) return undefined;
    const intervalMs = nowPlayingOpen ? 240 : 480;
    const timer = setInterval(async () => {
      const status = await audioManager.getProgress();
      const suppressTransientFalse =
        status.isPlaying === false &&
        lastPlayIntentTsRef.current > lastExplicitPauseTsRef.current &&
        (audioManager.isWithinPlayArmWindow?.() || Date.now() - lastPlayIntentTsRef.current < 2200);
      if (!suppressTransientFalse) {
        setIsPlaying((prev) => (prev === status.isPlaying ? prev : status.isPlaying));
      }
      const recentlySeeked = Date.now() - lastSeekTsRef.current < 750;
      setProgressState((prev) => ({
        positionSec: recentlySeeked ? prev.positionSec : status.positionSec,
        durationSec: status.durationSec > 0 ? status.durationSec : prev.durationSec,
        isBuffering: Boolean(status.isBuffering),
      }));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [currentTrack?.id, nowPlayingOpen]);

  const buildAndMergeUpcoming = useCallback((seedTrack, reqSeq, explicitGenreCtx = null) => {
    if (!seedTrack || groupSyncService.status === 'CONNECTED') return;
    const genreCtx = explicitGenreCtx || activeQueueContextRef.current;
    const activeSpec = resolveActiveGenreSpec(genreCtx || seedTrack);
    const recentTitles = recentTracksRef.current.map((t) => t.title).filter(Boolean);
    const existingBaseKeys = new Set([
      seedTrack.title,
      getBaseSongKey(seedTrack.title),
      ...recentTitles,
      ...queueRef.current.map((q) => getBaseSongKey(q.title)),
    ].filter(Boolean));

    musicApi
      .buildUpcomingQueue(seedTrack, existingBaseKeys, locationRef.current, 8, {
        genreContext: genreCtx,
      })
      .then((upcoming) => {
        if (!Array.isArray(upcoming) || upcoming.length === 0) return;
        if (reqSeq !== playRequestSeqRef.current) return;
        if (String(currentTrackRef.current?.id) !== String(seedTrack.id)) return;

        const baseQueue = queueRef.current;
        const existingIds = new Set(baseQueue.map((item) => String(item.id)));
        const filtered = upcoming.filter(
          (u) =>
            u &&
            !existingIds.has(String(u.id)) &&
            (!activeSpec || evaluateGenrePurity(u, activeSpec).allowed)
        );
        if (filtered.length === 0) return;

        const merged = [...baseQueue, ...filtered];
        queueRef.current = merged;
        setQueue(merged);
      })
      .catch(() => {});
  }, []);

  const shuffleUpcomingItems = useCallback((baseList, anchorIndex = 0) => {
    const safeIdx = Math.max(0, Math.min(baseList.length - 1, anchorIndex));
    const current = baseList[safeIdx];
    const others = baseList.filter((_, i) => i !== safeIdx);
    for (let i = others.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = others[i];
      others[i] = others[j];
      others[j] = tmp;
    }
    return current ? [current, ...others] : others;
  }, []);

  const toggleShuffle = useCallback(() => {
    if (guardListenerManualAction()) return;
    const nextShuffle = !shuffleEnabledRef.current;
    setShuffleEnabled(nextShuffle);
    shuffleEnabledRef.current = nextShuffle;

    const curQueue = queueRef.current;
    if (curQueue.length <= 1) return;
    const curIdx = Math.max(0, currentIndexRef.current);
    const activeTrack = curQueue[curIdx];

    if (nextShuffle) {
      if (originalQueueOrderRef.current.length === 0) {
        originalQueueOrderRef.current = [...curQueue];
      }
      const nextList = shuffleUpcomingItems(curQueue, curIdx);
      queueRef.current = nextList;
      currentIndexRef.current = 0;
      setQueue(nextList);
      setCurrentIndex(0);
    } else if (originalQueueOrderRef.current.length > 0) {
      const restored = [...originalQueueOrderRef.current];
      const origIdx = activeTrack
        ? restored.findIndex((t) => String(t.id) === String(activeTrack.id))
        : 0;
      const targetIdx = origIdx >= 0 ? origIdx : 0;
      queueRef.current = restored;
      currentIndexRef.current = targetIdx;
      setQueue(restored);
      setCurrentIndex(targetIdx);
    }
  }, [guardListenerManualAction, shuffleUpcomingItems]);

  useEffect(() => {
    const isListenerLocked = groupSyncService.status === 'CONNECTED';
    audioManager.setRepeatOne(repeatMode === 'one' && !isListenerLocked);
  }, [repeatMode, currentTrack?.id]);

  const cycleRepeatMode = useCallback(() => {
    if (guardListenerManualAction()) return;
    setRepeatMode((prev) => {
      const idx = REPEAT_MODES.indexOf(prev);
      const next = REPEAT_MODES[(idx + 1) % REPEAT_MODES.length];
      repeatModeRef.current = next;
      audioManager.setRepeatOne(next === 'one' && groupSyncService.status !== 'CONNECTED');
      return next;
    });
  }, [guardListenerManualAction]);

  const setRepeatModeSafe = useCallback((mode) => {
    if (guardListenerManualAction()) return;
    if (!REPEAT_MODES.includes(mode)) return;
    repeatModeRef.current = mode;
    audioManager.setRepeatOne(mode === 'one' && groupSyncService.status !== 'CONNECTED');
    setRepeatMode(mode);
  }, [guardListenerManualAction]);

  const playTrack = useCallback(
    async (track, trackList = [track], options = {}) => {
      if (!track) return;
      if (guardListenerManualAction()) return;
      const rawList = Array.isArray(trackList) && trackList.length > 0 ? [...trackList] : [track];
      originalQueueOrderRef.current = [...rawList];

      const rawIdx = rawList.findIndex((t) => String(t.id) === String(track.id));
      const anchorIdx = rawIdx >= 0 ? rawIdx : 0;

      let activeList = rawList;
      let resolvedIdx = anchorIdx;

      if (options?.shuffle === true) {
        setShuffleEnabled(true);
        shuffleEnabledRef.current = true;
        activeList = shuffleUpcomingItems(rawList, anchorIdx);
        resolvedIdx = 0;
      } else if (options?.preserveOrder !== false && !shuffleEnabledRef.current) {
        activeList = rawList;
        resolvedIdx = anchorIdx;
      } else if (shuffleEnabledRef.current && rawList.length > 1) {
        activeList = shuffleUpcomingItems(rawList, anchorIdx);
        resolvedIdx = 0;
      }

      const explicitCtx = options?.genreContext || null;
      const resolvedSpec = resolveActiveGenreSpec(explicitCtx || track);
      const nextGenreCtx = explicitCtx?.id || resolvedSpec
        ? {
            id: explicitCtx?.id || resolvedSpec?.id || null,
            title: explicitCtx?.title || resolvedSpec?.title || null,
            languages: explicitCtx?.languages || null,
          }
        : null;
      activeQueueContextRef.current = nextGenreCtx;
      setActiveQueueGenreLabel(nextGenreCtx?.title || null);
      prefetchedSmartNextRef.current = { forTrackId: null, nextTrack: null };

      const allLocal =
        activeList.length > 0 &&
        activeList.every((t) => Boolean(offlineDownloadManager.getLocalUriSync(t)));
      const shouldLockOffline = Boolean(
        options?.offlineOnly === true ||
          options?.source === 'offline-downloads' ||
          networkHealthService.isOffline ||
          allLocal
      );
      offlineQueueRef.current = shouldLockOffline;
      setIsOfflineQueue(shouldLockOffline);
      setOfflineQueueFinished(false);

      await startTrackAtIndex(activeList, resolvedIdx);

      // Populate Upcoming Song List strictly matching active genre & language (NEVER when offline-contained)
      const remainingTail = activeList.length - 1 - resolvedIdx;
      if (
        !shouldLockOffline &&
        (options?.source === 'search' ||
          activeList.length <= 1 ||
          (options?.source === 'genre-mix' && remainingTail <= 2)) &&
        groupSyncService.status !== 'CONNECTED'
      ) {
        buildAndMergeUpcoming(track, playRequestSeqRef.current, nextGenreCtx);
      }
    },
    [guardListenerManualAction, startTrackAtIndex, buildAndMergeUpcoming, shuffleUpcomingItems]
  );

  const upcomingTracks = useMemo(() => {
    if (currentIndex < 0 || currentIndex + 1 >= queue.length) return [];
    return queue.slice(currentIndex + 1);
  }, [queue, currentIndex]);

  const playFromUpcoming = useCallback(async (track) => {
    if (!track) return;
    if (guardListenerManualAction()) return;
    const list = queueRef.current;
    const absIdx = list.findIndex(
      (item, idx) => idx > currentIndexRef.current && String(item.id) === String(track.id)
    );
    if (absIdx >= 0) {
      await startTrackAtIndexRef.current?.(list, absIdx);
    }
  }, [guardListenerManualAction]);

  const removeUpcomingTrack = useCallback((trackId) => {
    const list = queueRef.current;
    const curIdx = currentIndexRef.current;
    const nextList = list.filter(
      (item, idx) => idx <= curIdx || String(item.id) !== String(trackId)
    );
    if (nextList.length !== list.length) {
      queueRef.current = nextList;
      setQueue(nextList);
    }
  }, []);

  const moveUpcomingTrack = useCallback((trackId, direction) => {
    const list = [...queueRef.current];
    const curIdx = currentIndexRef.current;
    const idx = list.findIndex(
      (item, i) => i > curIdx && String(item.id) === String(trackId)
    );
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx <= curIdx || targetIdx >= list.length) return;
    const temp = list[idx];
    list[idx] = list[targetIdx];
    list[targetIdx] = temp;
    queueRef.current = list;
    setQueue(list);
  }, []);

  const queueNextTrack = useCallback((track) => {
    if (!track) return;
    if (guardListenerManualAction()) return;
    const cur = currentTrackRef.current;
    if (cur && String(cur.id) === String(track.id)) return;
    const curIdx = Math.max(0, currentIndexRef.current);
    const cleaned = queueRef.current.filter(
      (item, idx) => idx <= curIdx || String(item.id) !== String(track.id)
    );
    const nextList = [
      ...cleaned.slice(0, curIdx + 1),
      track,
      ...cleaned.slice(curIdx + 1),
    ];
    queueRef.current = nextList;
    setQueue(nextList);

    if (groupSyncService.status === 'HOSTING') {
      musicApi
        .getStreamAccess(track)
        .then((res) => {
          const url = res?.streamUrl || track.playbackUrl;
          if (url) {
            groupSyncService.preselectHostNextTrack({ ...track, playbackUrl: url }).catch(() => {});
          }
        })
        .catch(() => {
          if (track.playbackUrl) {
            groupSyncService.preselectHostNextTrack(track).catch(() => {});
          }
        });
    }
  }, [guardListenerManualAction]);

  const clearPreselectedNextTrack = useCallback(() => {
    groupSyncService.clearPreselectedNextTrack().catch(() => {});
  }, []);

  const togglePlayPause = useCallback(async () => {
    if (guardListenerManualAction()) return;
    if (!currentTrack) return;
    const nextPlay = !isPlaying;
    if (nextPlay) {
      lastPlayIntentTsRef.current = Date.now();
    } else {
      lastExplicitPauseTsRef.current = Date.now();
      audioManager.markExplicitPause?.();
    }
    if (groupSyncService.status === 'HOSTING' && groupSyncService.connectedPeers.size > 0) {
      await groupSyncService.scheduleHostPlayState({
        track: currentTrack,
        isPlaying: nextPlay,
        positionSec: progressRef.current.positionSec,
      });
      return;
    }
    const nextState = await audioManager.setPlaying(nextPlay);
    setIsPlaying(nextState);
  }, [currentTrack, isPlaying, guardListenerManualAction]);

  const seekTo = useCallback(async (seconds) => {
    if (guardListenerManualAction()) return;
    const clamped = Math.max(0, Number(seconds) || 0);
    if (groupSyncService.status === 'HOSTING' && groupSyncService.connectedPeers.size > 0) {
      await groupSyncService.scheduleHostSeek(clamped, isPlayingRef.current);
      return;
    }
    lastSeekTsRef.current = Date.now();
    setProgressState((prev) => ({ ...prev, positionSec: clamped }));
    await audioManager.seekToSeconds(clamped);
  }, [guardListenerManualAction]);

  const playerValue = useMemo(
    () => ({
      queue,
      upcomingTracks,
      currentTrack,
      recentTracks,
      isPlaying,
      shuffleEnabled,
      repeatMode,
      activeQueueGenreLabel,
      grantedQualityKbps,
      nowPlayingOpen,
      isOfflineQueue,
      offlineQueueFinished,
      setNowPlayingOpen,
      playTrack,
      replayOfflineQueue,
      switchOfflineQueueToOnline,
      toggleShuffle,
      cycleRepeatMode,
      setRepeatMode: setRepeatModeSafe,
      playFromUpcoming,
      removeUpcomingTrack,
      moveUpcomingTrack,
      queueNextTrack,
      clearPreselectedNextTrack,
      togglePlayPause,
      skipNext,
      skipPrevious,
      seekTo,
    }),
    [
      queue,
      upcomingTracks,
      currentTrack,
      recentTracks,
      isPlaying,
      shuffleEnabled,
      repeatMode,
      activeQueueGenreLabel,
      grantedQualityKbps,
      nowPlayingOpen,
      isOfflineQueue,
      offlineQueueFinished,
      playTrack,
      replayOfflineQueue,
      switchOfflineQueueToOnline,
      toggleShuffle,
      cycleRepeatMode,
      setRepeatModeSafe,
      playFromUpcoming,
      removeUpcomingTrack,
      moveUpcomingTrack,
      queueNextTrack,
      clearPreselectedNextTrack,
      togglePlayPause,
      skipNext,
      skipPrevious,
      seekTo,
    ]
  );

  return (
    <PlayerContext.Provider value={playerValue}>
      <PlayerProgressContext.Provider value={progressState}>
        {children}
      </PlayerProgressContext.Provider>
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used inside PlayerProvider');
  }
  return ctx;
}

export function usePlayerProgress() {
  return useContext(PlayerProgressContext);
}
