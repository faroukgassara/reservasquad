import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { Routes } from '@/lib/routes';
import { VISIT_PROFILES } from '@/lib/visit';
import { languageLinks, localePath, siteOrigin } from '@/lib/visit-seo';

export const dynamic = 'force-dynamic';

/** The pages made for people who do not know us yet, in each language. */
export default function sitemap(): MetadataRoute.Sitemap {
    const origin = siteOrigin();
    const paths = [Routes.Visit.index, ...VISIT_PROFILES.map(({ slug }) => Routes.Visit.profile(slug)), Routes.Menu];
    return paths.flatMap((path) =>
        routing.locales.map((locale) => ({
            url: `${origin}${localePath(locale, path)}`,
            alternates: {
                languages: Object.fromEntries(Object.entries(languageLinks(path)).map(([language, address]) => [language, `${origin}${address}`])),
            },
        })),
    );
}
