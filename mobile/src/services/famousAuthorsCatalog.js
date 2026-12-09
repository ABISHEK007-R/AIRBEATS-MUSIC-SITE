import axios from 'axios';
import { DEFAULT_LOCATION } from './locationStore';
import { mediaSafety } from '../utils/mediaSafety';

const AUTHORS_BY_REGION = {
  'IN|Tamil Nadu': [
    { name: 'Anirudh Ravichander', role: 'Composer & Singer', bio: 'Modern Tamil & pan-Indian film score hitmaker.' },
    { name: 'A. R. Rahman', role: 'Oscar-Winning Composer', bio: 'Chennai-born maestro blending classical Indian & electronic music.' },
    { name: 'Ilaiyaraaja', role: 'Maestro Composer', bio: 'Legendary symphonic pioneer behind over 1,000 Indian film scores.' },
    { name: 'Yuvan Shankar Raja', role: 'Composer & Producer', bio: 'Acclaimed Tamil soundtrack innovator known for timeless youth anthems.' },
    { name: 'Sid Sriram', role: 'Playback Vocalist', bio: 'Soulful Carnatic-inspired vocalist behind Tamil & Telugu chart-toppers.' },
  ],
  'IN|Maharashtra': [
    { name: 'Arijit Singh', role: 'Playback Singer', bio: 'India’s most-streamed romantic & soulful Hindi voice.' },
    { name: 'Shreya Ghoshal', role: 'Vocalist', bio: 'Multi-award-winning singer celebrated across Hindi and regional cinema.' },
    { name: 'Pritam', role: 'Music Director', bio: 'Chart-topping Bollywood composer behind modern classics.' },
    { name: 'Vishal-Shekhar', role: 'Composer Duo', bio: 'Mumbai duo famed for high-energy Hindi pop and film soundtracks.' },
    { name: 'Sunidhi Chauhan', role: 'Vocalist', bio: 'Powerhouse live performer and iconic Bollywood singer.' },
  ],
  'IN|Punjab': [
    { name: 'Diljit Dosanjh', role: 'Singer & Performer', bio: 'Global Punjabi pop icon bridging Bhangra, hip-hop, and cinema.' },
    { name: 'Karan Aujla', role: 'Singer & Lyricist', bio: 'Contemporary Punjabi hitmaker blending hip-hop and folk melodies.' },
    { name: 'AP Dhillon', role: 'Singer & Producer', bio: 'Pioneering Indo-Canadian voice reshaping global Punjabi music.' },
    { name: 'Harrdy Sandhu', role: 'Pop Vocalist', bio: 'Hit Punjabi pop singer behind chart-topping dance & romantic singles.' },
  ],
  'IN|Karnataka': [
    { name: 'Sanjith Hegde', role: 'Playback Singer', bio: 'Versatile Bengaluru vocalist popular across Kannada and Tamil hits.' },
    { name: 'Raghu Dixit', role: 'Folk-Rock Artist', bio: 'Frontman fusing Kannada folk traditions with contemporary rock.' },
    { name: 'Vijay Prakash', role: 'Composer & Singer', bio: 'Acclaimed South Indian vocalist and award-winning performer.' },
    { name: 'A. R. Rahman', role: 'Composer', bio: 'Iconic South Indian and pan-Indian soundtrack composer.' },
  ],
  'IN|Kerala': [
    { name: 'K. S. Chithra', role: 'Playback Legend', bio: 'Beloved Malayalam & South Indian melody icon.' },
    { name: 'Vineeth Sreenivasan', role: 'Singer & Filmmaker', bio: 'Warm voice behind countless Malayalam romantic & indie favorites.' },
    { name: 'Sushin Shyam', role: 'Music Composer', bio: 'Kochi-based composer known for atmospheric Malayalam film scores.' },
    { name: 'K. J. Yesudas', role: 'Classical & Film Legend', bio: 'Timeless Malayalam and Indian playback icon.' },
  ],
  'IN|Telangana': [
    { name: 'S. Thaman', role: 'Composer', bio: 'High-energy Tollywood music director behind blockbuster soundtracks.' },
    { name: 'Devi Sri Prasad', role: 'Composer & Performer', bio: 'Telugu soundtrack powerhouse famous for chart-topping dance numbers.' },
    { name: 'M. M. Keeravani', role: 'Oscar-Winning Composer', bio: 'Master composer of epic Telugu and Indian cinema music.' },
    { name: 'Sid Sriram', role: 'Vocalist', bio: 'Beloved Telugu & Tamil romantic playback voice.' },
  ],
  'IN|Delhi': [
    { name: 'Prateek Kuhad', role: 'Indie Singer-Songwriter', bio: 'Acoustic indie storyteller heard around the world.' },
    { name: 'Badshah', role: 'Rapper & Producer', bio: 'Chart-topping Delhi hip-hop & Bollywood party hitmaker.' },
    { name: 'Ritviz', role: 'Electronic Producer', bio: 'Genre-blending Indian folktronica & indie pop producer.' },
    { name: 'Arijit Singh', role: 'Playback Singer', bio: 'Iconic Hindi ballad and pop vocalist.' },
  ],
  'IN|West Bengal': [
    { name: 'Arijit Singh', role: 'Vocalist', bio: 'Jiaganj-born superstar leading Hindi and Bengali music charts.' },
    { name: 'Anupam Roy', role: 'Singer-Songwriter', bio: 'Kolkata songwriter and composer of modern Bengali anthems.' },
    { name: 'Shreya Ghoshal', role: 'Vocalist', bio: 'Celebrated Bengali & Hindi playback virtuoso.' },
    { name: 'Fossils', role: 'Bengali Rock Band', bio: 'Pioneering Kolkata rock group led by Rupam Islam.' },
  ],
  US: [
    { name: 'The Weeknd', role: 'R&B & Synth-Pop Artist', bio: 'Multi-platinum creator of dark synth-pop & modern R&B anthems.' },
    { name: 'Taylor Swift', role: 'Singer-Songwriter', bio: 'Record-breaking storyteller spanning pop, indie folk, and country.' },
    { name: 'Kendrick Lamar', role: 'Hip-Hop Artist', bio: 'Pulitzer-winning West Coast lyricist and visionary producer.' },
    { name: 'Billie Eilish', role: 'Alt-Pop Singer', bio: 'Minimalist bedroom-pop innovator with unmistakable vocal intimacy.' },
    { name: 'Bruno Mars', role: 'Pop, Funk & Soul', bio: 'Showman fusing retro funk, R&B, and arena-sized pop hooks.' },
  ],
  GB: [
    { name: 'Adele', role: 'Soul & Pop Vocalist', bio: 'London powerhouse known for timeless vocal ballads.' },
    { name: 'Ed Sheeran', role: 'Singer-Songwriter', bio: 'Acoustic loop-pedal storyteller with global chart records.' },
    { name: 'Dua Lipa', role: 'Dance-Pop Artist', bio: 'London disco-pop star driving modern club & radio hits.' },
    { name: 'Coldplay', role: 'Alternative Rock Band', bio: 'Iconic British stadium rock band known for soaring anthems.' },
  ],
  CA: [
    { name: 'The Weeknd', role: 'R&B & Synth-Pop', bio: 'Toronto-born global pop and R&B phenomenon.' },
    { name: 'Drake', role: 'Hip-Hop & R&B', bio: 'Genre-defining Toronto rapper and melody maker.' },
    { name: 'Justin Bieber', role: 'Pop Vocalist', bio: 'Canadian pop star with decades of global #1 hits.' },
    { name: 'Shawn Mendes', role: 'Pop Singer-Songwriter', bio: 'Ontario acoustic-pop guitarist and vocalist.' },
  ],
  AU: [
    { name: 'Tame Impala', role: 'Psychedelic Pop Project', bio: 'Kevin Parker’s Perth studio project blending synth and psych-rock.' },
    { name: 'Sia', role: 'Pop Vocalist & Writer', bio: 'Adelaide-born powerhouse behind dramatic pop anthems.' },
    { name: 'The Kid LAROI', role: 'Pop & Hip-Hop', bio: 'Sydney-born chart-topper mixing melodic rap and pop.' },
    { name: 'Flume', role: 'Electronic Producer', bio: 'Pioneer of experimental future bass from Sydney.' },
  ],
  JP: [
    { name: 'Fujii Kaze', role: 'J-Pop Singer & Pianist', bio: 'Genre-fluid Japanese pianist blending soul, R&B, and J-Pop.' },
    { name: 'Kenshi Yonezu', role: 'Singer-Songwriter', bio: 'One of Japan’s leading contemporary pop & anime soundtrack artists.' },
    { name: 'YOASOBI', role: 'J-Pop Duo', bio: 'Tokyo electro-pop duo turning short fiction into viral anthems.' },
    { name: 'Ado', role: 'Vocalist', bio: 'Fierce Japanese powerhouse vocalist behind global hits.' },
  ],
  KR: [
    { name: 'BTS', role: 'Global Pop Group', bio: 'Seoul septet that redefined global pop, hip-hop, and performance.' },
    { name: 'IU', role: 'Singer-Songwriter', bio: 'Beloved South Korean soloist known for acoustic pop and ballads.' },
    { name: 'BLACKPINK', role: 'K-Pop Quartet', bio: 'Record-setting Seoul group blending pop, hip-hop, and EDM.' },
    { name: 'NewJeans', role: 'K-Pop Group', bio: 'Fresh Y2K-inspired R&B & UK-garage pop sound from Seoul.' },
  ],
  DE: [
    { name: 'Zedd', role: 'Electronic Producer', bio: 'German-born EDM & pop hitmaker behind melodic festival anthems.' },
    { name: 'Robin Schulz', role: 'DJ & Producer', bio: 'Pioneer of tropical and deep house radio hits.' },
    { name: 'Scorpions', role: 'Rock Band', bio: 'Legendary German hard-rock band known worldwide.' },
  ],
  FR: [
    { name: 'Daft Punk', role: 'Electronic Duo', bio: 'Iconic Paris duo that shaped house, synth-funk, and modern pop.' },
    { name: 'David Guetta', role: 'DJ & Producer', bio: 'Parisian electronic hitmaker bridging club beats and pop vocals.' },
    { name: 'Stromae', role: 'Singer & Producer', bio: 'Francophone electropop storyteller with theatrical rhythm.' },
  ],
  BR: [
    { name: 'Anitta', role: 'Pop & Funk Carioca', bio: 'Rio superstar bringing Brazilian baile funk to global stages.' },
    { name: 'Alok', role: 'DJ & Producer', bio: 'Brazil’s leading electronic dance music producer.' },
    { name: 'Seu Jorge', role: 'MPB & Samba', bio: 'Warm-voiced Brazilian singer blending samba, soul, and acoustic guitar.' },
  ],
};

const portraitCache = new Map();

async function tryWikipediaPortrait(artistName) {
  try {
    const slug = encodeURIComponent(artistName.replace(/\s+/g, '_'));
    const { data } = await axios.get(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
      { timeout: 3500 }
    );
    const thumb = data?.thumbnail?.source;
    return mediaSafety.validateTrustedArtworkUrl(thumb);
  } catch {
    return null;
  }
}

async function trySaavnPortraitOrSongArt(artistName, countryCode = 'IN') {
  try {
    const { data } = await axios.get('https://www.jiosaavn.com/api.php', {
      params: {
        __call: 'search.getArtistResults',
        _format: 'json',
        _marker: '0',
        cc: (countryCode || 'IN').toLowerCase(),
        includeMetaTags: '1',
        q: artistName,
        n: 2,
      },
      timeout: 4000,
    });
    const rawImg = data?.results?.[0]?.image;
    if (typeof rawImg === 'string' && !rawImg.includes('default')) {
      const hiRes = rawImg
        .replace(/^http:\/\//i, 'https://')
        .replace('50x50', '500x500')
        .replace('150x150', '500x500');
      const safe = mediaSafety.validateTrustedArtworkUrl(hiRes);
      if (safe) return safe;
    }

    // Fallback to artist's top track cover art on Saavn
    const songRes = await axios.get('https://www.jiosaavn.com/api.php', {
      params: {
        __call: 'search.getResults',
        _format: 'json',
        _marker: '0',
        cc: (countryCode || 'IN').toLowerCase(),
        includeMetaTags: '1',
        n: 2,
        q: artistName,
      },
      timeout: 4000,
    });
    const songArt = songRes?.data?.results?.[0]?.image;
    if (typeof songArt === 'string') {
      const hiArt = songArt
        .replace(/^http:\/\//i, 'https://')
        .replace('150x150', '500x500');
      return mediaSafety.validateTrustedArtworkUrl(hiArt);
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchArtistPortrait(artistName, countryCode = 'IN') {
  const key = artistName.toLowerCase();
  if (portraitCache.has(key) && portraitCache.get(key)) {
    return portraitCache.get(key);
  }

  // Wikipedia serves standard image/jpeg thumbnails reliably; race with Saavn artist/cover lookup
  const wikiFirst = await tryWikipediaPortrait(artistName);
  if (wikiFirst) {
    portraitCache.set(key, wikiFirst);
    return wikiFirst;
  }

  const saavnImg = await trySaavnPortraitOrSongArt(artistName, countryCode);
  if (saavnImg) {
    portraitCache.set(key, saavnImg);
    return saavnImg;
  }

  return null;
}

export function getAuthorsForLocation(location = DEFAULT_LOCATION) {
  const cc = (location?.countryCode || 'IN').toUpperCase();
  const state = location?.state || '';
  return (
    AUTHORS_BY_REGION[`${cc}|${state}`] ||
    AUTHORS_BY_REGION[cc] ||
    AUTHORS_BY_REGION['IN|Tamil Nadu']
  );
}

export async function loadFamousAuthorsWithPortraits(location = DEFAULT_LOCATION) {
  const baseList = getAuthorsForLocation(location);
  const cc = (location?.countryCode || 'IN').toUpperCase();

  const portraits = await Promise.all(
    baseList.map((author) => fetchArtistPortrait(author.name, cc))
  );

  return baseList.map((author, index) => ({
    ...author,
    countryCode: cc,
    imageUrl: portraits[index] || null,
  }));
}
