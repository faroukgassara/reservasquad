import { routing } from '@/i18n/routing';
import { COMPANY } from './company';
import type { VisitHours } from './visit';

/** What search engines and shared links read about the public pages. */

/** The Google page of the business (same place as lib/google-review.ts). */
export const MAP_URL =
    'https://www.google.com/maps/search/?api=1&query=Biblio%20Squad%20Sfax&query_place_id=ChIJ5zCOQpnTARMRMLhkRJz935Y';

type SiteEnv = { NEXT_PUBLIC_FRONT_URL?: string; NEXTAUTH_URL?: string };

/** The public address of the site: "https://workspace.bibliosquad.com". */
export function siteOrigin(env: SiteEnv = process.env as SiteEnv): string {
    return (env.NEXT_PUBLIC_FRONT_URL || env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export function localePath(locale: string, path: string): string {
    return locale === routing.defaultLocale ? path : `/${locale}${path}`;
}

/** The same page in each language. */
export function languageLinks(path: string): Record<string, string> {
    return {
        fr: localePath('fr', path),
        en: localePath('en', path),
        ar: localePath('ar', path),
        'x-default': localePath(routing.defaultLocale, path),
    };
}

/** The robots that draw the card of a shared link. Those of WhatsApp and Facebook give no language. */
const LINK_PREVIEW = /facebookexternalhit|facebot|whatsapp|telegrambot|twitterbot|linkedinbot|slackbot|discordbot/i;

/** The language of the card of a shared link, French like most of the visitors. Null for a browser or a search engine. */
export function cardLanguage(headers: Headers): string | null {
    if (headers.get('accept-language')) return null;
    return LINK_PREVIEW.test(headers.get('user-agent') ?? '') ? 'fr' : null;
}

/** The hours of the coming days, date by date: a holiday must not close every Wednesday. */
function openingHours(hours: VisitHours) {
    return hours.days.flatMap(({ date, ranges }) =>
        (ranges.length ? ranges : [{ opens: '00:00', closes: '00:00' }]).map(({ opens, closes }) => ({
            '@type': 'OpeningHoursSpecification',
            validFrom: date,
            validThrough: date,
            opens,
            closes,
        })),
    );
}

export function businessData({
    url,
    description,
    image,
    hours,
    priceRange,
}: {
    url: string;
    description: string;
    image: string;
    hours: VisitHours | null;
    priceRange: string | null;
}): Record<string, unknown> {
    return {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        name: COMPANY.name,
        description,
        url,
        image,
        telephone: `+216${COMPANY.phone}`,
        email: COMPANY.email,
        address: {
            '@type': 'PostalAddress',
            streetAddress: 'Route de Mahdia, km 5,5, Sakiet Eddaier',
            addressLocality: 'Sfax',
            postalCode: '3011',
            addressCountry: 'TN',
        },
        hasMap: MAP_URL,
        sameAs: [COMPANY.website, COMPANY.instagramUrl, COMPANY.facebookUrl].filter(Boolean),
        ...(hours && { openingHoursSpecification: openingHours(hours) }),
        ...(priceRange && { priceRange }),
    };
}

/** JSON that is safe inside a <script>: nothing in it can close the tag. */
export function pageData(data: Record<string, unknown>): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
