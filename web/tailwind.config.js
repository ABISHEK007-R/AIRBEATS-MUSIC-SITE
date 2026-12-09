/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0F14',
        surface: '#131A22',
        elevated: '#1A232E',
        emeraldBeat: '#1DB954',
      },
    },
  },
  plugins: [],
};
