import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { favoritesStore } from './favoritesStore';
import { locationStore } from './locationStore';
import { playlistStore } from './playlistStore';
import { mediaSafety } from '../utils/mediaSafety';

const { AirBeatsNative } = NativeModules;

function normalizeTitleArtistKey(track) {
  return `${String(track?.title || '').toLowerCase().trim()}|${String(track?.artistName || '').toLowerCase().trim()}`;
}

export async function requestStoragePermissionIfNeeded() {
  if (Platform.OS !== 'android') return true;
  if (Platform.Version >= 33) return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
      {
        title: 'Downloads Access',
        message: 'Allow AirBeats to scan Downloads for APK updates and library backups.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export const libraryBackupManager = {
  isNativeSupported() {
    return Boolean(AirBeatsNative);
  },

  async buildSnapshot() {
    const [playlists, favorites, location] = await Promise.all([
      playlistStore.load(),
      favoritesStore.load(),
      locationStore.load(),
    ]);

    return {
      schemaVersion: 1,
      app: 'AirBeats',
      exportedAt: new Date().toISOString(),
      location,
      favorites: favorites.map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: false })).filter(Boolean),
      playlists: playlists.map((pl) => ({
        publicId: pl.publicId,
        name: pl.name,
        description: pl.description,
        tracks: (pl.tracks || [])
          .map((item) => mediaSafety.sanitizeTrack(item?.track || item, { filterRingtones: false }))
          .filter(Boolean),
      })),
    };
  },

  async exportBackupToDownloads() {
    if (!AirBeatsNative?.writeDownloadsBackup) {
      throw new Error('Downloads export is only available on Android builds.');
    }
    const snapshot = await this.buildSnapshot();
    const path = await AirBeatsNative.writeDownloadsBackup(JSON.stringify(snapshot, null, 2));
    return { path, playlistCount: snapshot.playlists.length, favoriteCount: snapshot.favorites.length };
  },

  async mergeBackupJson(rawJson) {
    if (typeof rawJson !== 'string' || !rawJson.trim()) {
      return { mergedFavorites: 0, mergedPlaylists: 0 };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('Invalid backup JSON format.');
    }

    let mergedFavorites = 0;
    let mergedPlaylists = 0;

    // 1. Merge Favorite Songs safely (preserve existing + import missing)
    const incomingFavs = Array.isArray(parsed?.favorites) ? parsed.favorites : [];
    const currentFavs = await favoritesStore.load();
    const favKeys = new Set(currentFavs.map(normalizeTitleArtistKey));
    for (const rawTrack of incomingFavs) {
      const safe = mediaSafety.sanitizeTrack(rawTrack, { filterRingtones: false });
      if (!safe) continue;
      const k = normalizeTitleArtistKey(safe);
      if (!favKeys.has(k) && !favoritesStore.isFavorite(safe.id)) {
        await favoritesStore.toggle(safe);
        favKeys.add(k);
        mergedFavorites += 1;
      }
    }

    // 2. Merge Custom Playlists & tracks non-destructively (union merge on matching playlist names)
    const incomingPlaylists = Array.isArray(parsed?.playlists) ? parsed.playlists : [];
    const currentPlaylists = await playlistStore.load();
    for (const rawPl of incomingPlaylists) {
      const cleanName = mediaSafety.sanitizeText(rawPl?.name, 120, '');
      if (!cleanName) continue;

      let targetPl = currentPlaylists.find(
        (p) => p.name.trim().toLowerCase() === cleanName.trim().toLowerCase()
      );
      if (!targetPl) {
        try {
          targetPl = await playlistStore.create({
            name: cleanName,
            description: rawPl?.description || null,
          });
          mergedPlaylists += 1;
        } catch {
          // Concurrent/existing playlist
        }
      }

      if (targetPl && Array.isArray(rawPl?.tracks)) {
        for (const rawTrack of rawPl.tracks) {
          const safe = mediaSafety.sanitizeTrack(rawTrack, { filterRingtones: false });
          if (!safe) continue;
          try {
            await playlistStore.addTrack(targetPl.publicId, safe);
          } catch {
            // Skip duplicate track gracefully during merge
          }
        }
      }
    }

    return { mergedFavorites, mergedPlaylists };
  },

  async scanAndMergeDownloadsBackup() {
    if (!AirBeatsNative?.readDownloadsBackup) {
      return { found: false, mergedFavorites: 0, mergedPlaylists: 0 };
    }
    const raw = await AirBeatsNative.readDownloadsBackup();
    if (!raw) {
      return { found: false, mergedFavorites: 0, mergedPlaylists: 0 };
    }
    const stats = await this.mergeBackupJson(raw);
    return { found: true, ...stats };
  },

  async scanDownloadApks() {
    if (!AirBeatsNative?.scanDownloadApks) return [];
    await requestStoragePermissionIfNeeded();
    const list = await AirBeatsNative.scanDownloadApks();
    return Array.isArray(list) ? list : [];
  },

  async prepareAndInstallApk(apkPath) {
    if (!AirBeatsNative?.installApkUpdate) {
      throw new Error('APK installer requires an Android device build.');
    }
    // Automatically preserve & export Playlists + Favorites prior to installing update
    await this.exportBackupToDownloads().catch(() => {});
    await this.scanAndMergeDownloadsBackup().catch(() => {});
    return AirBeatsNative.installApkUpdate(apkPath);
  },

  async openDownloadsFolder() {
    if (!AirBeatsNative?.openDownloadsFolder) {
      throw new Error('Downloads launcher requires an Android device.');
    }
    return AirBeatsNative.openDownloadsFolder();
  },
};
