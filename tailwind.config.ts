import type { Config } from 'tailwindcss'

// Zarpe: colors and type taken from nautical charts. Deep-water ink, shoal blue,
// and the chart's magenta for routes.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Karla Variable"', 'Karla', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Spectral', 'Georgia', 'serif'],
      },
      colors: {
        canvas: '#F5F9F9',
        line: '#C9DDE3',
        ink: '#0F2F3A',
        muted: '#46616B',
        shoal: '#D5E8ED',
        route: '#A0136B',
        brand: { 50: '#EAF3F5', 100: '#D5E8ED', 200: '#B3D2DB', 300: '#8DBAC7', 500: '#2D6A7A', 600: '#14414F', 700: '#1D5566', 800: '#0B2630', 900: '#071C24' },
      },
      borderRadius: { xl: '6px', '2xl': '8px' },
      boxShadow: {
        card: '0 1px 0 rgba(15,47,58,0.04)',
        pop: '0 12px 32px -8px rgba(7,28,36,0.22), 0 4px 8px -4px rgba(7,28,36,0.10)',
      },
    },
  },
  plugins: [],
}

export default config
