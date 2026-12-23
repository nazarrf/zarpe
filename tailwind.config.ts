import type { Config } from 'tailwindcss'

// Zarpe: a trading-terminal look. Black screen, amber data, dense monospace
// figures, green for good and red for bad. Scales are inverted: low numbers are
// dark tints, high numbers are bright text.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // "serif" was the big-figure face; it is now the terminal's mono.
        serif: ['"IBM Plex Mono"', 'ui-monospace', 'Menlo', 'monospace'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: '#000000',
        panel: '#0A0A0A',
        line: '#262626',
        ink: '#E8E8E8',
        muted: '#8C8C8C',
        shoal: '#141414',
        route: '#FF9F1C',
        onbrand: '#000000',
        brand: { 50: '#1A1206', 100: '#241907', 200: '#3D2A0A', 300: '#6B4A12', 500: '#FFA028', 600: '#FF9F1C', 700: '#FFB347', 800: '#FFB84D', 900: '#000000' },
        slate: { 50: '#0F0F0F', 100: '#161616', 200: '#1F1F1F', 300: '#333333', 400: '#6E6E6E', 500: '#858585', 600: '#A6A6A6', 700: '#C7C7C7', 900: '#000000' },
        amber: { 50: '#221E05', 200: '#4D440A', 500: '#FFD60A', 700: '#FFE14D', 800: '#FFE875', 900: '#FFF09E' },
        sky: { 50: '#06182A', 200: '#0D3A63', 500: '#3FA9F5', 800: '#8CCBFA' },
        violet: { 50: '#1E0F2A', 200: '#45206A', 500: '#C77DFF', 800: '#DDB3FF' },
        emerald: { 50: '#06210F', 200: '#0E4A22', 500: '#22E06B', 600: '#3BE87C', 700: '#5CF08F', 800: '#86F5AC' },
        rose: { 50: '#2A0A0A', 200: '#5C1414', 500: '#FF4D4D', 600: '#FF6666', 700: '#FF8080', 800: '#FF9999', 900: '#FFB3B3' },
      },
      borderRadius: { sm: '1px', DEFAULT: '2px', md: '2px', lg: '2px', xl: '3px', '2xl': '3px' },
      boxShadow: {
        card: 'none',
        sm: 'none',
        pop: '0 0 0 1px #333, 0 12px 32px -8px rgba(0,0,0,0.9)',
      },
    },
  },
  plugins: [],
}

export default config
