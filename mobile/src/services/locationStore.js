import * as FileSystem from 'expo-file-system';

export const COUNTRIES_AND_STATES = [
  {
    countryCode: 'IN',
    countryName: 'India',
    states: [
      { name: 'Delhi', musicTag: 'Hindi Pop Indie', primaryLanguage: 'hindi', languages: ['hindi', 'punjabi'] },
      { name: 'Maharashtra', musicTag: 'Marathi Hindi hits', primaryLanguage: 'marathi', languages: ['marathi', 'hindi'] },
      { name: 'Punjab', musicTag: 'Punjabi hits', primaryLanguage: 'punjabi', languages: ['punjabi'] },
      { name: 'Karnataka', musicTag: 'Kannada hits', primaryLanguage: 'kannada', languages: ['kannada'] },
      { name: 'Kerala', musicTag: 'Malayalam hits', primaryLanguage: 'malayalam', languages: ['malayalam'] },
      { name: 'Telangana', musicTag: 'Telugu hits', primaryLanguage: 'telugu', languages: ['telugu'] },
      { name: 'West Bengal', musicTag: 'Bengali hits', primaryLanguage: 'bengali', languages: ['bengali'] },
      { name: 'Tamil Nadu', musicTag: 'Tamil hits', primaryLanguage: 'tamil', languages: ['tamil'] },
    ],
  },
  {
    countryCode: 'US',
    countryName: 'United States',
    states: [
      { name: 'California', musicTag: 'Pop Indie hits', primaryLanguage: 'english', languages: ['english'] },
      { name: 'New York', musicTag: 'Hip Hop R&B hits', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Texas', musicTag: 'Country Rock hits', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Georgia', musicTag: 'Trap Rap hits', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Florida', musicTag: 'Latin Pop Dance', primaryLanguage: 'spanish', languages: ['spanish', 'english'] },
      { name: 'Illinois', musicTag: 'House Soul hits', primaryLanguage: 'english', languages: ['english'] },
    ],
  },
  {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    states: [
      { name: 'London', musicTag: 'UK Pop Grime', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Manchester', musicTag: 'Indie Rock Electronic', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Scotland', musicTag: 'Celtic Pop Folk', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Wales', musicTag: 'Alternative Rock', primaryLanguage: 'english', languages: ['english'] },
    ],
  },
  {
    countryCode: 'CA',
    countryName: 'Canada',
    states: [
      { name: 'Ontario', musicTag: 'Toronto R&B Pop', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Quebec', musicTag: 'French Pop Indie', primaryLanguage: 'french', languages: ['french', 'english'] },
      { name: 'British Columbia', musicTag: 'Indie Chill Electronic', primaryLanguage: 'english', languages: ['english'] },
    ],
  },
  {
    countryCode: 'AU',
    countryName: 'Australia',
    states: [
      { name: 'New South Wales', musicTag: 'Australian Pop Indie', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Victoria', musicTag: 'Electronic Indie', primaryLanguage: 'english', languages: ['english'] },
      { name: 'Queensland', musicTag: 'Acoustic Surf Pop', primaryLanguage: 'english', languages: ['english'] },
    ],
  },
  {
    countryCode: 'JP',
    countryName: 'Japan',
    states: [
      { name: 'Tokyo', musicTag: 'J-Pop Anime City Pop', primaryLanguage: 'japanese', languages: ['japanese'] },
      { name: 'Osaka', musicTag: 'J-Rock Electronic', primaryLanguage: 'japanese', languages: ['japanese'] },
      { name: 'Kyoto', musicTag: 'Ambient Acoustic Japan', primaryLanguage: 'japanese', languages: ['japanese'] },
    ],
  },
  {
    countryCode: 'KR',
    countryName: 'South Korea',
    states: [
      { name: 'Seoul', musicTag: 'K-Pop hits', primaryLanguage: 'korean', languages: ['korean'] },
      { name: 'Busan', musicTag: 'K-Indie R&B', primaryLanguage: 'korean', languages: ['korean'] },
    ],
  },
  {
    countryCode: 'DE',
    countryName: 'Germany',
    states: [
      { name: 'Berlin', musicTag: 'Techno Electronic', primaryLanguage: 'german', languages: ['german', 'english'] },
      { name: 'Bavaria', musicTag: 'German Pop Dance', primaryLanguage: 'german', languages: ['german'] },
    ],
  },
  {
    countryCode: 'FR',
    countryName: 'France',
    states: [
      { name: 'Paris', musicTag: 'French House Electro', primaryLanguage: 'french', languages: ['french', 'english'] },
      { name: 'Lyon', musicTag: 'French Pop Chanson', primaryLanguage: 'french', languages: ['french'] },
    ],
  },
  {
    countryCode: 'BR',
    countryName: 'Brazil',
    states: [
      { name: 'São Paulo', musicTag: 'Brazilian Funk Pop', primaryLanguage: 'portuguese', languages: ['portuguese'] },
      { name: 'Rio de Janeiro', musicTag: 'Bossa Nova Samba', primaryLanguage: 'portuguese', languages: ['portuguese'] },
    ],
  },
];

export const DEFAULT_LOCATION = {
  countryCode: 'IN',
  countryName: 'India',
  state: 'Delhi',
  musicTag: 'Hindi Pop Indie',
  primaryLanguage: 'hindi',
  languages: ['hindi', 'punjabi'],
};

const COUNTRY_CODE_MAP = Object.fromEntries(
  COUNTRIES_AND_STATES.map((c) => [c.countryCode.toUpperCase(), c])
);

const COUNTRY_NAME_MAP = Object.fromEntries(
  COUNTRIES_AND_STATES.map((c) => [c.countryName.toLowerCase(), c])
);

export function getCountryDisplayName(codeOrName) {
  const raw = String(codeOrName || '').trim();
  if (!raw) return DEFAULT_LOCATION.countryName;
  const byCode = COUNTRY_CODE_MAP[raw.toUpperCase()];
  if (byCode) return byCode.countryName;
  const cleanedSlug = raw.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const byName = COUNTRY_NAME_MAP[cleanedSlug.toLowerCase()];
  if (byName) return byName.countryName;
  return cleanedSlug
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function normalizeLocation(input) {
  if (!input || typeof input !== 'object') return DEFAULT_LOCATION;
  const codeGuess = String(input.countryCode || '').trim().toUpperCase();
  const nameGuess = String(input.countryName || '').replace(/[-_]+/g, ' ').trim().toLowerCase();

  const matchedCountry =
    COUNTRY_CODE_MAP[codeGuess] ||
    COUNTRY_NAME_MAP[nameGuess] ||
    COUNTRIES_AND_STATES[0];

  const matchedState =
    matchedCountry.states.find(
      (s) => s.name.toLowerCase() === String(input.state || '').trim().toLowerCase()
    ) || matchedCountry.states[0];

  return {
    countryCode: matchedCountry.countryCode,
    countryName: matchedCountry.countryName,
    state: matchedState.name,
    musicTag: matchedState.musicTag,
    primaryLanguage: matchedState.primaryLanguage || 'english',
    languages: Array.isArray(matchedState.languages)
      ? matchedState.languages
      : [matchedState.primaryLanguage || 'english'],
  };
}

export function getStateLanguageProfile(input) {
  const norm = normalizeLocation(input);
  const primary = norm.primaryLanguage || 'english';
  const displayLanguage = primary.charAt(0).toUpperCase() + primary.slice(1);
  return {
    primaryLanguage: primary,
    languages: norm.languages || [primary],
    displayLanguage,
    state: norm.state,
    countryCode: norm.countryCode,
    countryName: norm.countryName,
  };
}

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
      // Migrate legacy un-selected installs away from older Tamil Nadu default
      if (
        !parsed?.manualSelection &&
        String(parsed?.state || '').toLowerCase() === 'tamil nadu'
      ) {
        cachedLocation = DEFAULT_LOCATION;
        return cachedLocation;
      }
      cachedLocation = normalizeLocation(parsed);
      return cachedLocation;
    } catch {
      return cachedLocation;
    }
  },

  async save(location) {
    cachedLocation = { ...normalizeLocation(location), manualSelection: true };
    if (LOCATION_FILE) {
      try {
        await FileSystem.writeAsStringAsync(LOCATION_FILE, JSON.stringify(cachedLocation));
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
