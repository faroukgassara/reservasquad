import { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

const config: NextConfig = {
    images: {
        remotePatterns: [
            {
                protocol: 'http',
                hostname: 'localhost',
                port: '4000',
                pathname: '/**',
            },
            {
                protocol: 'http',
                hostname: '127.0.0.1',
                port: '4000',
                pathname: '/**',
            },
            {
                protocol: 'https',
                hostname: '**',
            },
            {
                protocol: 'http',
                hostname: '**',
            },
        ],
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