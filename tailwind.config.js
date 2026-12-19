/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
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
