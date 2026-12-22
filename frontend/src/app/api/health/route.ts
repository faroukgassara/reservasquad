import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 8000;

/** One address for an uptime monitor: 200 only when the web app, the API and the database all answer. */
export async function GET() {
    try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, '');
        const res = await fetch(`${apiUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (res.ok) return NextResponse.json({ status: 'ok' });
    } catch {
        // Answered below: the API is off or too slow.
    }
    return NextResponse.json({ status: 'error' }, { status: 503 });
}
