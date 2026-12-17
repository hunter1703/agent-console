import type { MetadataRoute } from 'next'
import { lightTheme } from '@/lib/constants/theme'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Agent Console',
    short_name: 'Assistants',
    description: 'Your personal workspace for helpful AI assistants',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: lightTheme.surface,
    theme_color: lightTheme.primary,
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  }
}
