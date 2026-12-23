import type { VisitInfo } from './visit';

/** For the API, all the visitors of the site have one address: a crowd on this page must not close the sign-in. */
const KEEP_MS = 60_000;
const TIMEOUT_MS = 4_000;

let last: { askedAt: number; info: Promise<VisitInfo | null> } | null = null;

async function askApi(apiUrl: string): Promise<VisitInfo | null> {
    try {
        // Not the store of Next: after a quiet night, it gives the hours of the day before to the first visitor.
        const response = await fetch(`${apiUrl}/public/visit`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) return null;
        return ((await response.json()) as { data?: VisitInfo }).data ?? null;
    } catch {
        return null;
    }
}

/** What the public page shows. Null when the API does not answer: the page then stays up, without prices or hours. */
export async function fetchVisitInfo(): Promise<VisitInfo | null> {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '');
    if (!apiUrl) return null;
    if (!last || Date.now() - last.askedAt >= KEEP_MS) last = { askedAt: Date.now(), info: askApi(apiUrl) };
    const asked = last;
    const info = await asked.info;
    if (!info && last === asked) last = null;
    return info;
}
