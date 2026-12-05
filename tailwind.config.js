/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '1.25rem', screens: { '2xl': '1200px' } },
    extend: {
      colors: {
        ivory: { DEFAULT: '#F8F1ED', 50: '#FDFAF8', 100: '#F8F1ED', 200: '#F1E5DE' },
        rose: { dusty: '#E8CFCB', muted: '#B98291', 50: '#FBF3F2', 100: '#F4E4E1' },
        burgundy: { DEFAULT: '#713E50', 600: '#5E3242', 700: '#4A2734', 50: '#F5ECEF' },
        champagne: { DEFAULT: '#B99B79', 50: '#F7F1EA', 100: '#EDE2D5' },
        ink: { DEFAULT: '#2B1F24', soft: '#5C4D53', muted: '#8C7D82' },
        ok: { DEFAULT: '#4F7A63', bg: '#EAF2EC' },
        warn: { DEFAULT: '#A8742F', bg: '#F8EEDD' },
        sep: { DEFAULT: '#A4475A', bg: '#F7E6E9' },
        unk: { DEFAULT: '#7C7480', bg: '#EFECEF' },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Cormorant Garamond"', '"IBM Plex Sans Arabic"', 'serif'],
      },
      borderRadius: { xl: '1rem', '2xl': '1.25rem', '3xl': '1.75rem' },
      boxShadow: {
        soft: '0 1px 2px rgba(113,62,80,0.04), 0 8px 24px -12px rgba(113,62,80,0.12)',
        lift: '0 2px 4px rgba(113,62,80,0.05), 0 18px 40px -18px rgba(113,62,80,0.22)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '200% 0' }, '100%': { backgroundPosition: '-200% 0' } },
      },
      animation: { shimmer: 'shimmer 1.6s linear infinite' },
    },
  },
  plugins: [],
}
