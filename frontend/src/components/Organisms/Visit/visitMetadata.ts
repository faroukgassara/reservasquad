import type { Metadata } from 'next';
import type { Locale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { COMPANY } from '@/lib/company';
import { Routes } from '@/lib/routes';
import { priceText, startingPrice, VISIT_PROFILES, type VisitProfile } from '@/lib/visit';
import { fetchVisitInfo } from '@/lib/visit-api';
import { languageLinks, localePath, siteOrigin } from '@/lib/visit-seo';

/** The picture of a shared link, 1200 × 630, with the title in the language of the page. */
export const sharePicture = (locale: string) => `/visite/partage-${locale}.png`;

/** Title, description and shared picture of the public page, or of the page of one public. */
export async function visitMetadata(locale: Locale, profile: VisitProfile | null): Promise<Metadata> {
    const t = await getTranslations({ locale, namespace: 'visit' });
    const slug = VISIT_PROFILES.find(({ key }) => key === profile)?.slug;
    const path = slug ? Routes.Visit.profile(slug) : Routes.Visit.index;
    const lowest = profile ? null : startingPrice((await fetchVisitInfo())?.passes ?? []);
    const title = profile ? t(`profiles.${profile}.metaTitle`) : t('meta.title');
    const description = profile
        ? t(`profiles.${profile}.metaDescription`)
        : lowest == null
          ? t('meta.descriptionPlain')
          : t('meta.description', { price: priceText(lowest, locale) });
    return {
        metadataBase: new URL(siteOrigin()),
        title,
        description,
        alternates: { canonical: localePath(locale, path), languages: languageLinks(path) },
        // The rest of the site asks search engines to stay out (see the locale layout).
        robots: { index: true, follow: true },
        openGraph: {
            type: 'website',
            siteName: COMPANY.name,
            title,
            description,
            url: localePath(locale, path),
            images: [{ url: sharePicture(locale), width: 1200, height: 630, alt: t('meta.imageAlt') }],
        },
        twitter: { card: 'summary_large_image' },
    };
}
