import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'IBM Plex Sans', 'Tajawal', 'Segoe UI', 'Tahoma', 'sans-serif'],
      },
      colors: {
        // هوية سعودية/خليجية: أخضر عميق + ذهبي هادئ
        brand: {
          50: '#eef7f2',
          100: '#d7ece1',
          200: '#aed9c4',
          300: '#7cbf9f',
          400: '#4aa07a',
          500: '#2a8460',
          600: '#186b4d',
          700: '#0f5540',
          800: '#0b4434',
          900: '#08362a',
        },
        gold: {
          50: '#fdf9ee',
          100: '#f8efd3',
          200: '#f0dfa8',
          300: '#e4c879',
          500: '#c2a03c',
          600: '#9d7f28',
          700: '#7a621f',
        },
        sand: {
          50: '#fbf9f4',
          100: '#f5f1e6',
          200: '#eae2cf',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(11,68,52,0.04), 0 12px 32px -12px rgba(11,68,52,0.18)',
      },
    },
  },
  plugins: [],
};
export default config;
