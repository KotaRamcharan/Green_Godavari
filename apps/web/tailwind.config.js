/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Outfit', 'sans-serif'],
      },
      colors: {
        owner: { primary: '#1A237E', light: '#3949AB', dark: '#0D1557', accent: '#5C6BC0', bg: '#0D1B4A' },
        staff: { primary: '#00695C', light: '#00897B', dark: '#004D40', accent: '#4DB6AC', bg: '#003D36' },
      },
      borderRadius: { DEFAULT: '12px', sm: '8px', lg: '16px', xl: '24px' },
      backdropBlur: { xs: '4px' },
    },
  },
  plugins: [],
};
