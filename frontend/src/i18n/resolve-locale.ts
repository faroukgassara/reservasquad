import { hasLocale } from 'next-intl';
import { routing } from './routing';

/** The language of a page address, or the default one when it is unknown. */
export async function resolveLocale(params: Promise<{ locale: string }>) {
    const { locale } = await params;
    return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
}
