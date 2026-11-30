import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Tajawal', 'Segoe UI', 'Tahoma', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f0f7ff',
          100: '#dceaff',
          200: '#c0d9fe',
          300: '#94c1fc',
          400: '#61a1f8',
          500: '#3c82f3',
          600: '#2663e8',
          700: '#1f4ed6',
          800: '#2041ad',
          900: '#1f3a88',
        },
      },
    },
  },
  plugins: [],
};
export default config;
