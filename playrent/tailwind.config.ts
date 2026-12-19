import type { Config } from 'tailwindcss';

// Візуальна система PLAY RENT: «Льодовик» — сніг, глибокий синій, крижаний блакитний.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        snow: '#F6FAFD',
        frost: { 50: '#EEF6FC', 100: '#DCEDF9', 200: '#BFDDF2', 300: '#93C5E6', 400: '#5FA6D6' },
        ink: { DEFAULT: '#0B1F3A', 900: '#0B1F3A', 800: '#12305A', 700: '#1D4377', 600: '#2F5C97', 500: '#56789F', 400: '#8199B5', 300: '#B3C2D4' },
        signal: '#FF6B3D', // єдиний «аварійний» акцент — маркер трас/попереджень
        pine: '#1F8A5B',
      },
      fontFamily: {
        sans: ['"Onest Variable"', 'system-ui', 'sans-serif'],
        display: ['"Unbounded Variable"', '"Onest Variable"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(11,31,58,.04), 0 12px 32px -16px rgba(11,31,58,.18)',
        lift: '0 2px 0 rgba(11,31,58,.04), 0 24px 48px -20px rgba(11,31,58,.28)',
      },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(14px)' }, to: { opacity: '1', transform: 'none' } },
        fall: { from: { transform: 'translateY(-10vh)' }, to: { transform: 'translateY(110vh)' } },
        pop: { '0%': { transform: 'scale(.9)', opacity: '0' }, '60%': { transform: 'scale(1.03)' }, '100%': { transform: 'scale(1)', opacity: '1' } },
        slideIn: { from: { opacity: '0', transform: 'translateX(24px)' }, to: { opacity: '1', transform: 'none' } },
        slideBack: { from: { opacity: '0', transform: 'translateX(-24px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: {
        rise: 'rise .6s cubic-bezier(.2,.7,.2,1) both',
        pop: 'pop .45s cubic-bezier(.2,.8,.3,1) both',
        'step-fwd': 'slideIn .4s cubic-bezier(.2,.7,.2,1) both',
        'step-back': 'slideBack .4s cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [],
};
export default config;
