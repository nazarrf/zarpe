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
      // Night chart: the same sea chart, read under a red-dimmed bridge light.
      colors: {
        canvas: '#06161C',
        panel: '#0C222A',
        line: '#1E3F4A',
        ink: '#E4EEF0',
        muted: '#8DA7B0',
        shoal: '#10303A',
        route: '#E0559E',
        brand: { 50: '#0F2E37', 100: '#143A45', 200: '#1E4F5C', 300: '#2F6C7B', 500: '#4FA3B5', 600: '#1F7F92', 700: '#7FC8D6', 800: '#2A94A8', 900: '#04121A' },
        slate: { 50: '#0A1D24', 100: '#12282F', 200: '#1B333B', 300: '#2A4650', 400: '#6B8590', 500: '#8299A2', 600: '#A3B6BD', 700: '#C3D1D6', 900: '#020A0D' },
        amber: { 50: '#2A2210', 200: '#5A4515', 500: '#F2B33D', 700: '#F5C366', 800: '#F7CF80', 900: '#FADDA0' },
        sky: { 50: '#0E2838', 200: '#1D4A63', 500: '#38B6F0', 800: '#8FD3F5' },
        violet: { 50: '#211A3A', 200: '#3E3270', 500: '#A48BFA', 800: '#C9B8FD' },
        emerald: { 50: '#0D2B22', 200: '#1A5240', 500: '#2DD4A0', 600: '#3FDCAB', 700: '#6BE5BE', 800: '#8EECCD' },
        rose: { 50: '#2E1420', 200: '#5C2338', 500: '#F4607E', 600: '#F57A93', 700: '#F890A5', 800: '#FAA7B8', 900: '#FCC2CE' },
      },
      borderRadius: { xl: '6px', '2xl': '8px' },
      boxShadow: {
        card: '0 1px 0 rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.03)',
        pop: '0 16px 40px -8px rgba(0,0,0,0.6), 0 4px 10px -4px rgba(0,0,0,0.4)',
      },
    },
  },
  plugins: [],
}

export default config
