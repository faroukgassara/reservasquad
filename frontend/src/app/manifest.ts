import type { MetadataRoute } from 'next';

// Literal hex values: the manifest is read by the OS, not by Tailwind (Bleu Nuit Squad / Blanc Cassé, see theme/colors.ts).
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Biblio Squad',
        short_name: 'Biblio Squad',
        description: 'Votre carte d’accès, vos points et votre abonnement Biblio Squad.',
        start_url: '/espace',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F7F8FA',
        theme_color: '#253165',
        icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
    };
}
