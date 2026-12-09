import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { musicApi } from '../api/musicApi';
import { audioManager } from '../services/audioManager';
import { listeningHistoryStore } from '../services/listeningHistoryStore';

const PlayerContext = createContext(null);

export function PlayerProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [recentTracks, setRecentTracks] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [grantedQualityKbps, setGrantedQualityKbps] = useState(320);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);

  const currentTrack = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  useEffect(() => {
    listeningHistoryStore.load().then(setRecentTracks).catch(() => {});
  }, []);

  useEffect(() => {
    if (!currentTrack) return undefined;
    const timer = setInterval(async () => {
      const status = await audioManager.getProgress();
      setIsPlaying(status.isPlaying);
      setPositionSec(status.positionSec);
      if (status.durationSec > 0) {
        setDurationSec(status.durationSec);
      }
    }, 800);
    return () => clearInterval(timer);
  }, [currentTrack]);

  const startTrackAtIndex = useCallback(async (list, index) => {
    const target = list[index];
    if (!target) return;

    try {
      const stream = await musicApi.getStreamAccess(target);
      setGrantedQualityKbps(stream.grantedQualityKbps || 320);

      await audioManager.init((status) => {
        setIsPlaying(status.isPlaying);
        setPositionSec(status.positionSec);
        if (status.durationSec > 0) {
          setDurationSec(status.durationSec);
        }
        if (status.didJustFinish && index + 1 < list.length) {
          startTrackAtIndex(list, index + 1);
        }
      });

      await audioManager.playTrack({
        id: target.id,
        title: target.title,
        artist: target.artistName,
        album: target.albumName,
        artwork: target.albumArtUrl,
        url: stream.streamUrl,
        durationMs: target.durationMs,
      });

      setQueue(list);
      setCurrentIndex(index);
      setIsPlaying(true);
      setDurationSec((target.durationMs || 0) / 1000);

      const updatedHistory = await listeningHistoryStore.record(target);
      setRecentTracks([...updatedHistory]);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Unable to stream this track.';
      Alert.alert('Playback Error', msg);
    }
  }, []);

  const playTrack = useCallback(
    async (track, trackList = [track]) => {
      const idx = trackList.findIndex((t) => t.id === track.id);
      await startTrackAtIndex(trackList, idx >= 0 ? idx : 0);
    },
    [startTrackAtIndex]
  );

  const togglePlayPause = useCallback(async () => {
    if (!currentTrack) return;
    const nextState = await audioManager.togglePlayPause(isPlaying);
    setIsPlaying(nextState);
  }, [currentTrack, isPlaying]);

  const skipNext = useCallback(async () => {
    if (queue.length === 0) return;
    const nextIdx = (currentIndex + 1) % queue.length;
    await startTrackAtIndex(queue, nextIdx);
  }, [queue, currentIndex, startTrackAtIndex]);

  const skipPrevious = useCallback(async () => {
    if (queue.length === 0) return;
    const prevIdx = (currentIndex - 1 + queue.length) % queue.length;
    await startTrackAtIndex(queue, prevIdx);
  }, [queue, currentIndex, startTrackAtIndex]);

  const seekTo = useCallback(async (seconds) => {
    await audioManager.seekToSeconds(seconds);
    setPositionSec(seconds);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        queue,
        currentTrack,
        recentTracks,
        isPlaying,
        positionSec,
        durationSec,
        grantedQualityKbps,
        nowPlayingOpen,
        setNowPlayingOpen,
        playTrack,
        togglePlayPause,
        skipNext,
        skipPrevious,
        seekTo,
      }}
    >
      {children}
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
