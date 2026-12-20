import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name:             'EagleViewFX',
    short_name:       'EagleViewFX',
    description:      'Currency strength, pair screener and trading sessions — 1D to 5Y',
    id:               '/',
    categories:       ['finance'],
    start_url:        '/',
    display:          'standalone',
    background_color: '#0b1220',
    theme_color:      '#0b1220',
    orientation:      'portrait',
    icons: [
      {
        src:     '/apple-icon.png',
        sizes:   '180x180',
        type:    'image/png',
        purpose: 'any',
      },
      {
        src:     '/icon.svg',
        sizes:   'any',
        type:    'image/svg+xml',
        purpose: 'any',
      },
    ],
  }
}
