import { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

/** The only places the web server may fetch a picture from: the backend here, and the media address of this installation. */
const pictureServers = ['http://localhost:4000', 'http://127.0.0.1:4000', process.env.NEXT_PUBLIC_MEDIA_URL]
    .filter((address): address is string => !!address && URL.canParse(address))
    .map((address) => {
        const { protocol, hostname, port, pathname } = new URL(address);
        return {
            protocol: protocol === 'https:' ? ('https' as const) : ('http' as const),
            hostname,
            port,
            pathname: `${pathname.replace(/\/$/, '')}/**`,
        };
    });

const config: NextConfig = {
    images: {
        remotePatterns: pictureServers,
    },
    async redirects() {
        // The newsletter moved from Caisse to Paramètres: keep old bookmarks working.
        return [
            // The Today page was removed: old links open the calendar.
            { source: '/today', destination: '/calendar', permanent: false },
            { source: '/:locale(en|fr|ar)/today', destination: '/:locale/calendar', permanent: false },
            { source: '/caisse/newsletters', destination: '/settings/newsletters', permanent: true },
            { source: '/caisse/newsletters/:id', destination: '/settings/newsletters/:id', permanent: true },
            { source: '/:locale(en|fr|ar)/caisse/newsletters', destination: '/:locale/settings/newsletters', permanent: true },
            {
                source: '/:locale(en|fr|ar)/caisse/newsletters/:id',
                destination: '/:locale/settings/newsletters/:id',
                permanent: true,
            },
        ];
    },
    async headers() {
        return [
            {
                source: '/:path*',
                headers: [
                    // A file is only what its type says, no other site may show the app in a frame,
                    // and a link going out does not carry the page it came from.
                    { key: 'X-Content-Type-Options', value: 'nosniff' },
                    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
                    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                ],
            },
            {
                source: '/sw.js',
                headers: [
                    { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
                    { key: 'Service-Worker-Allowed', value: '/' },
                ],
            },
        ];
    },
    webpack(config) {
        config.module.rules.push({
            test: /\.svg$/i,
            use: ['@svgr/webpack'],
        });
        return config;
    },
    // Turbopack (Next.js 15 dev mode) needs separate SVG config
    turbopack: {
        rules: {
            '*.svg': {
                loaders: ['@svgr/webpack'],
                as: '*.js',
            },
        },
    },
};

export default withNextIntl(config);