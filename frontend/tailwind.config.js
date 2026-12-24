/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        display: ['Bricolage Grotesque', 'Plus Jakarta Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        owner: { primary: '#49751D', light: '#5D9227', dark: '#2C4A12', sprout: '#A9D66B', bg: '#F6F7F1' },
        staff: { primary: '#1E6B52', light: '#288567', dark: '#134837', accent: '#6FC2A6', bg: '#F6F7F1' },
        harvest: { DEFAULT: '#C87B12', light: '#E59826', dark: '#9E5E08' },
        terracotta: { DEFAULT: '#D15B40', light: '#F08A6C' },
      },
      borderRadius: { DEFAULT: '10px', sm: '6px', lg: '14px', xl: '20px' },
      backdropBlur: { xs: '4px' },
    },
  },
  plugins: [],
};
