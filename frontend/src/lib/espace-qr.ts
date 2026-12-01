import { routing } from '@/i18n/routing';

/**
 * Turns the text of a scanned QR into a student-space path the app can open itself, or null.
 *
 * Accepted: links to this site (the current address or the configured public one) that lead into
 * the student space, e.g. the Space QR (`/espace/join/<token>`) and the Entrance QR (`/espace/enter`).
 * The locale prefix is dropped so the app keeps the language the student is using.
 */
export function espacePathFromQr(text: string): string | null {
    let url: URL;
    try {
        url = new URL(text.trim());
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

    const ownOrigins = new Set([window.location.origin]);
    const configured = process.env.NEXT_PUBLIC_FRONT_URL?.trim();
    if (configured) {
        try {
            ownOrigins.add(new URL(configured).origin);
        } catch {
            // Misconfigured URL: only the current address is trusted.
        }
    }
    if (!ownOrigins.has(url.origin)) return null;

    const localePrefix = new RegExp(`^/(${routing.locales.join('|')})(?=/|$)`);
    const path = url.pathname.replace(localePrefix, '') || '/';
    if (path !== '/espace' && !path.startsWith('/espace/')) return null;

    return `${path}${url.search}`;
}
