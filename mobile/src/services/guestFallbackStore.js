const DEMO_TRACKS = [
  {
    id: 1,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-001',
    title: 'Neon Skyline',
    artistName: 'Synthwave Collective',
    albumName: 'Midnight Drive',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    durationMs: 245000,
    genre: 'Electronic',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 128,
    adFree: false,
    popularityScore: 92,
  },
  {
    id: 2,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-002',
    title: 'Velvet Horizon',
    artistName: 'Luna & The Echoes',
    albumName: 'Starlight Sessions',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    durationMs: 218000,
    genre: 'Indie Pop',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 128,
    adFree: false,
    popularityScore: 88,
  },
  {
    id: 3,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-003',
    title: 'Quantum Pulse (Studio Master)',
    artistName: 'Kairo Beats',
    albumName: 'Hi-Fi Exclusives',
    albumArtUrl: null,
    playbackUrl: null,
    durationMs: 274000,
    genre: 'Ambient Techno',
    explicitContent: false,
    premiumOnly: true,
    streamable: false,
    audioQualityKbps: 128,
    adFree: false,
    popularityScore: 96,
  },
  {
    id: 4,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-004',
    title: 'Golden Hour Acoustic',
    artistName: 'Maya Lin',
    albumName: 'Unplugged Vol. 2',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    durationMs: 196000,
    genre: 'Acoustic',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 128,
    adFree: false,
    popularityScore: 84,
  },
  {
    id: 5,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-005',
    title: 'Obsidian Bassline (Lossless Cut)',
    artistName: 'Vortex Audio',
    albumName: 'Club Vault',
    albumArtUrl: null,
    playbackUrl: null,
    durationMs: 262000,
    genre: 'Deep House',
    explicitContent: false,
    premiumOnly: true,
    streamable: false,
    audioQualityKbps: 128,
    adFree: false,
    popularityScore: 95,
  },
];

const DEMO_PLANS = [
  {
    planCode: 'FREE',
    name: 'AirBeats Free',
    description: 'Ad-supported streaming at standard 128 kbps audio quality.',
    priceCents: 0,
    currency: 'USD',
    billingInterval: 'NONE',
    maxAudioKbps: 128,
    adFree: false,
    allowsOffline: false,
  },
  {
    planCode: 'PREMIUM_MONTHLY',
    name: 'AirBeats Premium Monthly',
    description: 'Ad-free high-fidelity 320 kbps streaming, unlimited skips, and exclusive releases.',
    priceCents: 999,
    currency: 'USD',
    billingInterval: 'MONTHLY',
    maxAudioKbps: 320,
    adFree: true,
    allowsOffline: true,
  },
  {
    planCode: 'PREMIUM_ANNUAL',
    name: 'AirBeats Premium Annual',
    description: 'Full Premium benefits for 12 months at two months free.',
    priceCents: 9990,
    currency: 'USD',
    billingInterval: 'ANNUAL',
    maxAudioKbps: 320,
    adFree: true,
    allowsOffline: true,
  },
];

let offlineGuestActive = false;
let localPlaylists = [
  {
    publicId: 'guest-pl-1',
    name: 'Guest Favorites',
    description: 'Your quick-start listening mix',
    coverImageUrl: null,
    publicVisible: false,
    ownerPublicId: 'offline-guest',
    ownerDisplayName: 'Guest Listener',
    trackCount: 2,
    tracks: [
      { position: 0, addedAt: new Date().toISOString(), track: DEMO_TRACKS[0] },
      { position: 1, addedAt: new Date().toISOString(), track: DEMO_TRACKS[1] },
    ],
  },
];

export const guestFallbackStore = {
  isOfflineGuestActive() {
    return offlineGuestActive;
  },

  setOfflineGuestActive(active) {
    offlineGuestActive = Boolean(active);
  },

  getFeaturedTracks(limit = 20) {
    return DEMO_TRACKS.slice(0, limit);
  },

  searchTracks(query, limit = 20) {
    const q = (query || '').trim().toLowerCase();
    return DEMO_TRACKS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        (t.albumName && t.albumName.toLowerCase().includes(q)) ||
        (t.genre && t.genre.toLowerCase().includes(q))
    ).slice(0, limit);
  },

  getStreamAccess(trackId) {
    const track = DEMO_TRACKS.find((t) => t.id === trackId);
    if (!track) {
      throw new Error('Track not found.');
    }
    if (track.premiumOnly || !track.playbackUrl) {
      const err = new Error('This exclusive track requires an active AirBeats Premium subscription.');
      err.response = { status: 402, data: { message: err.message } };
      throw err;
    }
    return {
      trackId: track.id,
      title: track.title,
      artistName: track.artistName,
      streamUrl: track.playbackUrl,
      grantedQualityKbps: 128,
      adFree: false,
      premiumOnly: false,
    };
  },

  getPlaylists() {
    return localPlaylists.map((pl) => ({ ...pl, trackCount: pl.tracks.length }));
  },

  getPlaylist(publicId) {
    const pl = localPlaylists.find((p) => p.publicId === publicId);
    if (!pl) throw new Error('Playlist not found.');
    return { ...pl, trackCount: pl.tracks.length };
  },

  createPlaylist({ name, description }) {
    const created = {
      publicId: `guest-pl-${Date.now()}`,
      name,
      description: description || null,
      coverImageUrl: null,
      publicVisible: false,
      ownerPublicId: 'offline-guest',
      ownerDisplayName: 'Guest Listener',
      trackCount: 0,
      tracks: [],
    };
    localPlaylists = [created, ...localPlaylists];
    return created;
  },

  deletePlaylist(publicId) {
    localPlaylists = localPlaylists.filter((p) => p.publicId !== publicId);
  },

  addTrack(publicId, trackId) {
    const pl = localPlaylists.find((p) => p.publicId === publicId);
    const track = DEMO_TRACKS.find((t) => t.id === trackId);
    if (!pl || !track) throw new Error('Playlist or track not found.');
    if (pl.tracks.some((item) => item.track.id === trackId)) {
      const err = new Error('Track is already in this playlist.');
      err.response = { status: 409, data: { message: err.message } };
      throw err;
    }
    pl.tracks.push({
      position: pl.tracks.length,
      addedAt: new Date().toISOString(),
      track,
    });
    pl.trackCount = pl.tracks.length;
    return { ...pl };
  },

  removeTrack(publicId, trackId) {
    const pl = localPlaylists.find((p) => p.publicId === publicId);
    if (!pl) throw new Error('Playlist not found.');
    pl.tracks = pl.tracks
      .filter((item) => item.track.id !== trackId)
      .map((item, idx) => ({ ...item, position: idx }));
    pl.trackCount = pl.tracks.length;
    return { ...pl };
  },

  getPlans() {
    return DEMO_PLANS;
  },

  getMySubscription() {
    return {
      planCode: 'FREE',
      planName: 'AirBeats Free (Guest)',
      status: 'ACTIVE',
      maxAudioKbps: 128,
      adFree: false,
      allowsOffline: false,
      cancelAtPeriodEnd: false,
    };
  },
};
