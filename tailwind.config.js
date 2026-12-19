/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"SF Pro Display"',
          '"Figtree"',
          'system-ui',
          'sans-serif'
        ],
        mono: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"Figtree"',
          'system-ui',
          'sans-serif'
        ]
      },
      colors: {
        obsidian: {
          DEFAULT: '#141824',
          elevated: '#1E2433',
          slate: '#1A2236'
        },
        paper: '#FFFFFF',
        frost: '#F6F7FB',
        cobalt: {
          DEFAULT: '#2563EB',
          deep: '#1D4ED8',
          ice: '#38BDF8',
          tint: '#EBF3FF',
          soft: '#F3F8FF'
        }
      }
    }
  },
  plugins: []
};
