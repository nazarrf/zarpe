import type { Config } from 'tailwindcss'

// Zarpe "night harbor" terminal: blue-black canvas, signal-orange accent, chart-cyan headings.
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
        canvas: '#05080D',
        panel: '#0B1018',
        line: '#1E2836',
        ink: '#E4EAF2',
        muted: '#7E8A9C',
        shoal: '#111824',
        route: '#FF6B2C',
        onbrand: '#000000',
        brand: { 50: '#1F0D09', 100: '#2A120C', 200: '#45190F', 300: '#7A2A18', 500: '#FF7A40', 600: '#FF6B2C', 700: '#FF8C52', 800: '#FFA673', 900: '#05080D' },
        slate: { 50: '#0C121B', 100: '#121A26', 200: '#1A2432', 300: '#2B3748', 400: '#5E6B7E', 500: '#7A8799', 600: '#9DA8B8', 700: '#C2CBD8', 900: '#05080D' },
        amber: { 50: '#221E05', 200: '#4D440A', 500: '#FFD60A', 700: '#FFE14D', 800: '#FFE875', 900: '#FFF09E' },
        sky: { 50: '#06182A', 200: '#0D3A63', 500: '#3FA9F5', 800: '#8CCBFA' },
        violet: { 50: '#1E0F2A', 200: '#45206A', 500: '#C77DFF', 800: '#DDB3FF' },
        emerald: { 50: '#06210F', 200: '#0E4A22', 500: '#22E06B', 600: '#3BE87C', 700: '#5CF08F', 800: '#86F5AC' },
        rose: { 50: '#2A0814', 200: '#5C122B', 500: '#FF3D71', 600: '#FF5A86', 700: '#FF7A9C', 800: '#FF99B3', 900: '#FFB8CB' },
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
