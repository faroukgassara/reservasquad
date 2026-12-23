import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/visit-seo';

/** Read when it is asked for: the address of the site is a setting of the server, not of the build. */
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: { userAgent: '*', allow: '/', disallow: '/api/' },
        sitemap: `${siteOrigin()}/sitemap.xml`,
    };
}
