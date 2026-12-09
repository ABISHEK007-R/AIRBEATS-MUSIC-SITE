import * as FileSystem from 'expo-file-system';

export const COUNTRIES_AND_STATES = [
  {
    countryCode: 'IN',
    countryName: 'India',
    states: [
      { name: 'Tamil Nadu', musicTag: 'Tamil hits' },
      { name: 'Maharashtra', musicTag: 'Bollywood Hindi hits' },
      { name: 'Punjab', musicTag: 'Punjabi hits' },
      { name: 'Karnataka', musicTag: 'Kannada hits' },
      { name: 'Kerala', musicTag: 'Malayalam hits' },
      { name: 'Telangana', musicTag: 'Telugu hits' },
      { name: 'Delhi', musicTag: 'Hindi Pop Indie' },
      { name: 'West Bengal', musicTag: 'Bengali hits' },
    ],
  },
  {
    countryCode: 'US',
    countryName: 'United States',
    states: [
      { name: 'California', musicTag: 'Pop Indie hits' },
      { name: 'New York', musicTag: 'Hip Hop R&B hits' },
      { name: 'Texas', musicTag: 'Country Rock hits' },
      { name: 'Georgia', musicTag: 'Trap Rap hits' },
      { name: 'Florida', musicTag: 'Latin Pop Dance' },
      { name: 'Illinois', musicTag: 'House Soul hits' },
    ],
  },
  {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    states: [
      { name: 'London', musicTag: 'UK Pop Grime' },
      { name: 'Manchester', musicTag: 'Indie Rock Electronic' },
      { name: 'Scotland', musicTag: 'Celtic Pop Folk' },
      { name: 'Wales', musicTag: 'Alternative Rock' },
    ],
  },
  {
    countryCode: 'CA',
    countryName: 'Canada',
    states: [
      { name: 'Ontario', musicTag: 'Toronto R&B Pop' },
      { name: 'Quebec', musicTag: 'French Pop Indie' },
      { name: 'British Columbia', musicTag: 'Indie Chill Electronic' },
    ],
  },
  {
    countryCode: 'AU',
    countryName: 'Australia',
    states: [
      { name: 'New South Wales', musicTag: 'Australian Pop Indie' },
      { name: 'Victoria', musicTag: 'Electronic Indie' },
      { name: 'Queensland', musicTag: 'Acoustic Surf Pop' },
    ],
  },
  {
    countryCode: 'JP',
    countryName: 'Japan',
    states: [
      { name: 'Tokyo', musicTag: 'J-Pop Anime City Pop' },
      { name: 'Osaka', musicTag: 'J-Rock Electronic' },
      { name: 'Kyoto', musicTag: 'Ambient Acoustic Japan' },
    ],
  },
  {
    countryCode: 'KR',
    countryName: 'South Korea',
    states: [
      { name: 'Seoul', musicTag: 'K-Pop hits' },
      { name: 'Busan', musicTag: 'K-Indie R&B' },
    ],
  },
  {
    countryCode: 'DE',
    countryName: 'Germany',
    states: [
      { name: 'Berlin', musicTag: 'Techno Electronic' },
      { name: 'Bavaria', musicTag: 'German Pop Dance' },
    ],
  },
  {
    countryCode: 'FR',
    countryName: 'France',
    states: [
      { name: 'Paris', musicTag: 'French House Electro' },
      { name: 'Lyon', musicTag: 'French Pop Chanson' },
    ],
  },
  {
    countryCode: 'BR',
    countryName: 'Brazil',
    states: [
      { name: 'São Paulo', musicTag: 'Brazilian Funk Pop' },
      { name: 'Rio de Janeiro', musicTag: 'Bossa Nova Samba' },
    ],
  },
];

export const DEFAULT_LOCATION = {
  countryCode: 'IN',
  countryName: 'India',
  state: 'Tamil Nadu',
  musicTag: 'Tamil hits',
};

const LOCATION_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_location.json`
  : null;

let cachedLocation = DEFAULT_LOCATION;

export const locationStore = {
  async load() {
    if (!LOCATION_FILE) return cachedLocation;
    try {
      const info = await FileSystem.getInfoAsync(LOCATION_FILE);
      if (!info.exists) return cachedLocation;
      const raw = await FileSystem.readAsStringAsync(LOCATION_FILE);
      const parsed = JSON.parse(raw);
      if (parsed?.countryCode && parsed?.state) {
        cachedLocation = parsed;
      }
      return cachedLocation;
    } catch {
      return cachedLocation;
    }
  },

  async save(location) {
    cachedLocation = location;
    if (LOCATION_FILE) {
      try {
        await FileSystem.writeAsStringAsync(LOCATION_FILE, JSON.stringify(location));
      } catch {
        // Keep in-memory selection if disk write fails.
      }
    }
    return cachedLocation;
  },

  getSnapshot() {
    return cachedLocation;
  },
};
