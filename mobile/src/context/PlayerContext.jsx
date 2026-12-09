import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { musicApi } from '../api/musicApi';
import { audioManager } from '../services/audioManager';
import { listeningHistoryStore } from '../services/listeningHistoryStore';

const PlayerContext = createContext(null);
const PlayerProgressContext = createContext({ positionSec: 0, durationSec: 0, isBuffering: false });

export function PlayerProvider({ children }) {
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
  const playRequestSeqRef = useRef(0);
  const startTrackAtIndexRef = useRef(null);

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  useEffect(() => {
    listeningHistoryStore.load().then(setRecentTracks).catch(() => {});
  }, []);

  const startTrackAtIndex = useCallback(async (list, index) => {
    const target = list[index];
    if (!target) return;

    playRequestSeqRef.current += 1;
    const reqSeq = playRequestSeqRef.current;

    // Update active track state immediately so UI reflects intent without flickering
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

      const updatedHistory = await listeningHistoryStore.record(target);
      setRecentTracks([...updatedHistory]);
    } catch (err) {
      if (reqSeq !== playRequestSeqRef.current) return;
      setIsPlaying(false);
      setProgressState((prev) => ({ ...prev, isBuffering: false }));
      const msg = err.response?.data?.message || err.message || 'Unable to stream this track.';
      Alert.alert('Playback Error', msg);
    }
  }, []);

  startTrackAtIndexRef.current = startTrackAtIndex;

  const skipNext = useCallback(async () => {
    const q = queueRef.current;
    if (q.length === 0) return;
    const nextIdx = (currentIndexRef.current + 1) % q.length;
    await startTrackAtIndexRef.current?.(q, nextIdx);
  }, []);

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
        setProgressState((prev) => ({
          positionSec: typeof status.positionSec === 'number' ? status.positionSec : prev.positionSec,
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
          const q = queueRef.current;
          const nextIdx = currentIndexRef.current + 1;
          if (nextIdx < q.length) {
            startTrackAtIndexRef.current?.(q, nextIdx);
          } else {
            setIsPlaying(false);
          }
        }
      },
      onRemoteNext: () => {
        skipNext();
      },
      onRemotePrevious: () => {
        skipPrevious();
      },
    });
  }, [skipNext, skipPrevious]);

  // Lightweight polling strictly for active track progress bar updates
  useEffect(() => {
    if (!currentTrack) return undefined;
    const timer = setInterval(async () => {
      const status = await audioManager.getProgress();
      setIsPlaying(status.isPlaying);
      setProgressState((prev) => ({
        positionSec: status.positionSec,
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
    const clamped = Math.max(0, seconds);
    await audioManager.seekToSeconds(clamped);
    setProgressState((prev) => ({ ...prev, positionSec: clamped }));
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
