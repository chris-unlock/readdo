import type { MetadataRoute } from 'next'

// Served at /manifest.webmanifest. Icon URLs come from app/icon.tsx
// (generateImageMetadata ids) and app/apple-icon.tsx.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Readdo',
    short_name: 'Readdo',
    description: 'An old-school RSS reader for a better relationship with the internet.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon/192', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/apple-icon', sizes: '180x180', type: 'image/png' },
    ],
  }
}
