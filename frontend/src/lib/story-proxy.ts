import { NextRequest, NextResponse } from 'next/server';

/** Passes a call to the API as it is: JSON, a form with a photo, or a photo coming back. */
export async function forwardToApi(req: NextRequest, backendPath: string): Promise<NextResponse> {
    const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
    const authorization = req.headers.get('authorization');
    const contentType = req.headers.get('content-type');
    const hasBody = req.method !== 'GET';
    const res = await fetch(`${base}${backendPath}`, {
        method: req.method,
        headers: {
            ...(authorization && { Authorization: authorization }),
            ...(hasBody && contentType && { 'Content-Type': contentType }),
        },
        body: hasBody ? await req.arrayBuffer() : undefined,
        cache: 'no-store',
    });
    return new NextResponse(res.body, {
        status: res.status,
        headers: {
            'Content-Type': res.headers.get('content-type') ?? 'application/json',
            // Stories can be hidden or removed at any moment: no copy is kept on the way.
            'Cache-Control': 'private, no-store',
        },
    });
}
