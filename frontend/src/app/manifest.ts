import type { MetadataRoute } from 'next';

// Literal hex values: the manifest is read by the OS, not by Tailwind (Bleu Nuit Squad / Blanc Cassé, see theme/colors.ts).
export default function manifest(): MetadataRoute.Manifest {
    // handle_links isn't in Next's manifest type yet: it asks Android Chrome to open links to this
    // site (e.g. a Space or Entrance QR scanned with the phone camera) in the installed app.
    const linkHandling = { handle_links: 'preferred' } as Partial<MetadataRoute.Manifest>;
    return {
        ...linkHandling,
        // Kept from when only the student space was installable: changing it would orphan existing installs.
        id: '/espace',
        // Reuse the open app window for such links instead of stacking new ones.
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        name: 'Biblio Squad',
        short_name: 'Biblio Squad',
        description: 'Biblio Squad : réservations, caisse, recettes et espace membre.',
        // "/" sends each user to their own home (staff launcher, till, student space) or to the login.
        start_url: '/',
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
