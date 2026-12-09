import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { musicApi } from '../api/musicApi';
import { useLocation } from './LocationContext';
import { audioManager } from '../services/audioManager';
import { listeningHistoryStore } from '../services/listeningHistoryStore';
import { extractPrimaryArtist, getBaseSongKey } from '../services/openCatalogService';

const PlayerContext = createContext(null);
const PlayerProgressContext = createContext({ positionSec: 0, durationSec: 0, isBuffering: false });

export function PlayerProvider({ children }) {
  const { location } = useLocation();
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [recentTracks, setRecentTracks] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [grantedQualityKbps, setGrantedQualityKbps] = useState(320);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);

  const [progressState, setProgressState] = useState({
    positionSec: 0,
    durationSec: 0,
    isBuffering: false,
  });

  const queueRef = useRef([]);
  const currentIndexRef = useRef(-1);
  const locationRef = useRef(location);
  const recentTracksRef = useRef([]);
  const playRequestSeqRef = useRef(0);
  const lastSeekTsRef = useRef(0);
  const startTrackAtIndexRef = useRef(null);

  locationRef.current = location;
  recentTracksRef.current = recentTracks;

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  useEffect(() => {
    listeningHistoryStore.load().then(setRecentTracks).catch(() => {});
  }, []);

  const prefetchNextTrack = useCallback((list, index) => {
    const candidate = list?.[index + 1];
    if (candidate?.playbackUrl) {
      musicApi.getStreamAccess(candidate).catch(() => {});
    }
  }, []);

  const startTrackAtIndex = useCallback(
    async (list, index) => {
      const target = list[index];
      if (!target) return;

      playRequestSeqRef.current += 1;
      const reqSeq = playRequestSeqRef.current;

      queueRef.current = list;
      currentIndexRef.current = index;
      setQueue(list);
      setCurrentIndex(index);
      setIsPlaying(true);
      setProgressState({
        positionSec: 0,
        durationSec: (target.durationMs || 0) / 1000,
        isBuffering: true,
      });

      try {
        const stream = await musicApi.getStreamAccess(target);
        if (reqSeq !== playRequestSeqRef.current) return;

        setGrantedQualityKbps(stream.grantedQualityKbps || 320);

        await audioManager.playTrack({
          id: target.id,
          title: target.title,
          artist: target.artistName,
          album: target.albumName,
          artwork: target.albumArtUrl,
          url: stream.streamUrl,
          durationMs: target.durationMs,
        });
        if (reqSeq !== playRequestSeqRef.current) return;

        prefetchNextTrack(list, index);

        const updatedHistory = await listeningHistoryStore.record(target);
        setRecentTracks([...updatedHistory]);
      } catch (err) {
        if (reqSeq !== playRequestSeqRef.current) return;
        setIsPlaying(false);
        setProgressState((prev) => ({ ...prev, isBuffering: false }));
        const msg = err.response?.data?.message || err.message || 'Unable to stream this track.';
        Alert.alert('Playback Error', msg);
      }
    },
    [prefetchNextTrack]
  );

  startTrackAtIndexRef.current = startTrackAtIndex;

  const handleSmartAutoNext = useCallback(async () => {
    const q = queueRef.current;
    const finishedIdx = currentIndexRef.current;
    const finishedTrack = q[finishedIdx];
    if (!finishedTrack) {
      setIsPlaying(false);
      return;
    }

    const finishedBase = getBaseSongKey(finishedTrack.title);
    const finishedArtist = extractPrimaryArtist(finishedTrack.artistName).toLowerCase();
    const recentBaseSet = new Set(recentTracksRef.current.map((t) => getBaseSongKey(t.title)));

    // 1. Look forward in active queue skipping alternate versions/remixes of the finished song
    const remaining = q
      .map((item, idx) => ({ item, idx }))
      .filter(({ item, idx }) => {
        if (idx <= finishedIdx) return false;
        const base = getBaseSongKey(item.title);
        return !finishedBase || base !== finishedBase;
      });

    const sameArtistCandidate =
      finishedArtist && finishedArtist !== 'unknown artist'
        ? remaining.find(({ item }) =>
            (item.artistName || '').toLowerCase().includes(finishedArtist)
          )
        : null;

    if (sameArtistCandidate) {
      await startTrackAtIndexRef.current?.(q, sameArtistCandidate.idx);
      return;
    }

    if (remaining.length > 0) {
      await startTrackAtIndexRef.current?.(q, remaining[0].idx);
      return;
    }

    // 2. Dynamically fetch related song by the same artist or closely related genre/region
    try {
      const excluded = new Set([finishedBase, ...recentBaseSet].filter(Boolean));
      const related = await musicApi.findRelatedNextTrack(
        finishedTrack,
        excluded,
        locationRef.current
      );
      if (related) {
        const nextQueue = [...q, related];
        await startTrackAtIndexRef.current?.(nextQueue, nextQueue.length - 1);
        return;
      }
    } catch {
      // Stop cleanly if offline and no related tracks remain
    }

    setIsPlaying(false);
  }, []);

  const skipNext = useCallback(async () => {
    const q = queueRef.current;
    if (q.length === 0) return;
    if (currentIndexRef.current + 1 < q.length) {
      await startTrackAtIndexRef.current?.(q, currentIndexRef.current + 1);
      return;
    }
    await handleSmartAutoNext();
  }, [handleSmartAutoNext]);

  const skipPrevious = useCallback(async () => {
    const q = queueRef.current;
    if (q.length === 0) return;
    const prevIdx = (currentIndexRef.current - 1 + q.length) % q.length;
    await startTrackAtIndexRef.current?.(q, prevIdx);
  }, []);

  useEffect(() => {
    audioManager.setCallbacks({
      onStatusChange: (status) => {
        if (typeof status.isPlaying === 'boolean') {
          setIsPlaying(status.isPlaying);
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

        if (status.error) {
          Alert.alert('Playback Error', status.error);
        }

        if (status.didJustFinish) {
          handleSmartAutoNext();
        }
      },
      onRemoteNext: () => {
        skipNext();
      },
      onRemotePrevious: () => {
        skipPrevious();
      },
    });
  }, [handleSmartAutoNext, skipNext, skipPrevious]);

  useEffect(() => {
    if (!currentTrack) return undefined;
    const timer = setInterval(async () => {
      const status = await audioManager.getProgress();
      setIsPlaying(status.isPlaying);
      const recentlySeeked = Date.now() - lastSeekTsRef.current < 750;
      setProgressState((prev) => ({
        positionSec: recentlySeeked ? prev.positionSec : status.positionSec,
        durationSec: status.durationSec > 0 ? status.durationSec : prev.durationSec,
        isBuffering: Boolean(status.isBuffering),
      }));
    }, 650);
    return () => clearInterval(timer);
  }, [currentTrack?.id]);

  const playTrack = useCallback(
    async (track, trackList = [track]) => {
      if (!track) return;
      const list = Array.isArray(trackList) && trackList.length > 0 ? trackList : [track];
      const idx = list.findIndex((t) => String(t.id) === String(track.id));
      await startTrackAtIndex(list, idx >= 0 ? idx : 0);
    },
    [startTrackAtIndex]
  );

  const togglePlayPause = useCallback(async () => {
    if (!currentTrack) return;
    const nextState = await audioManager.togglePlayPause(isPlaying);
    setIsPlaying(nextState);
  }, [currentTrack, isPlaying]);

  const seekTo = useCallback(async (seconds) => {
    const clamped = Math.max(0, Number(seconds) || 0);
    lastSeekTsRef.current = Date.now();
    setProgressState((prev) => ({ ...prev, positionSec: clamped }));
    await audioManager.seekToSeconds(clamped);
  }, []);

  const playerValue = useMemo(
    () => ({
      queue,
      currentTrack,
      recentTracks,
      isPlaying,
      grantedQualityKbps,
      nowPlayingOpen,
      setNowPlayingOpen,
      playTrack,
      togglePlayPause,
      skipNext,
      skipPrevious,
      seekTo,
    }),
    [
      queue,
      currentTrack,
      recentTracks,
      isPlaying,
      grantedQualityKbps,
      nowPlayingOpen,
      playTrack,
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
