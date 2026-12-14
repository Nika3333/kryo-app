/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      colors: {
        obsidian: {
          DEFAULT: '#090D16',
          elevated: '#111827',
          slate: '#0F172A'
        },
        paper: '#FFFFFF',
        frost: '#F4F7FA',
        cobalt: {
          DEFAULT: '#1D63FF',
          deep: '#154AD6',
          ice: '#00C2FF',
          tint: '#E8F1FF',
          soft: '#F0F6FF'
        }
      }
    }
  },
  plugins: []
};
