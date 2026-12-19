import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/karla'
import '@fontsource/spectral/500.css'
import '@fontsource/spectral/600.css'
import '@fontsource/spectral/400-italic.css'
import '@fontsource/spectral/600-italic.css'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Zarpe', template: '%s · Zarpe' },
  description: 'Every exported unit by VIN, from purchase to the destination port.',
  appleWebApp: { capable: true, title: 'Zarpe', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#06161C',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  )
}
