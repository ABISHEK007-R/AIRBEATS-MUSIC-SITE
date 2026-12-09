import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { playlistApi } from '../api/playlistApi';
import { favoritesStore } from '../services/favoritesStore';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [playlists, setPlaylists] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [addTargetTrack, setAddTargetTrack] = useState(null);

  const refreshAll = useCallback(async () => {
    const [pls, favs] = await Promise.all([
      playlistApi.getMyPlaylists().catch(() => []),
      favoritesStore.load().catch(() => []),
    ]);
    setPlaylists(pls);
    setFavorites(favs);
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const favoriteIdSet = useMemo(
    () => new Set(favorites.map((item) => String(item.id))),
    [favorites]
  );

  const isFavorite = useCallback(
    (trackId) => favoriteIdSet.has(String(trackId)),
    [favoriteIdSet]
  );

  const toggleFavorite = useCallback(async (track) => {
    if (!track) return false;
    const { favorites: nextList, added } = await favoritesStore.toggle(track);
    setFavorites([...nextList]);
    return added;
  }, []);

  const createPlaylist = useCallback(async ({ name, description }) => {
    const created = await playlistApi.createPlaylist({
      name,
      description: description || null,
      publicVisible: false,
    });
    const next = await playlistApi.getMyPlaylists().catch(() => []);
    setPlaylists(next);
    return created;
  }, []);

  const renamePlaylist = useCallback(async (publicId, { name, description }) => {
    const updated = await playlistApi.renamePlaylist(publicId, { name, description });
    const next = await playlistApi.getMyPlaylists().catch(() => []);
    setPlaylists(next);
    return updated;
  }, []);

  const deletePlaylist = useCallback(async (publicId) => {
    await playlistApi.deletePlaylist(publicId);
    const next = await playlistApi.getMyPlaylists().catch(() => []);
    setPlaylists(next);
  }, []);

  const addTrackToPlaylist = useCallback(async (publicId, track) => {
    const updated = await playlistApi.addTrack(publicId, track);
    const next = await playlistApi.getMyPlaylists().catch(() => []);
    setPlaylists(next);
    return updated;
  }, []);

  const removeTrackFromPlaylist = useCallback(async (publicId, trackId) => {
    const updated = await playlistApi.removeTrack(publicId, trackId);
    const next = await playlistApi.getMyPlaylists().catch(() => []);
    setPlaylists(next);
    return updated;
  }, []);

  const openAddToPlaylist = useCallback((track) => {
    setAddTargetTrack(track);
  }, []);

  const closeAddToPlaylist = useCallback(() => {
    setAddTargetTrack(null);
  }, []);

  const value = useMemo(
    () => ({
      playlists,
      favorites,
      addTargetTrack,
      isFavorite,
      toggleFavorite,
      refreshAll,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      openAddToPlaylist,
      closeAddToPlaylist,
    }),
    [
      playlists,
      favorites,
      addTargetTrack,
      isFavorite,
      toggleFavorite,
      refreshAll,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      openAddToPlaylist,
      closeAddToPlaylist,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used inside LibraryProvider');
  }
  return ctx;
}
