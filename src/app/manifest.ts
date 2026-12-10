import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NalarPlay — Portal Game Simulasi & Strategi',
    short_name: 'NalarPlay',
    description: 'Platform game simulasi bisnis dan strategi instan.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#07191C',
    theme_color: '#07191C',
    icons: [
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
