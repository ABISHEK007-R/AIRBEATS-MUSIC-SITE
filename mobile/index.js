import { registerRootComponent } from 'expo';
import App from './src/App';

registerRootComponent(App);

// Register native background & lock-screen media playback service when running
// in an EAS Development / Production native build.
try {
  const TrackPlayer = require('react-native-track-player').default;
  const playbackService = require('./src/services/playbackService').default;
  TrackPlayer.registerPlaybackService(() => playbackService);
} catch (err) {
  // Expo Go fallback: audioManager automatically falls back to expo-av background audio.
  console.info('TrackPlayer native module unavailable in this runtime; using Expo AV fallback.');
}
