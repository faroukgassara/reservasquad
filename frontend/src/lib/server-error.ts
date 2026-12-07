import { NextResponse } from 'next/server';

/**
 * The answer of a route handler that failed unexpectedly: the details go to the server log,
 * never to the browser.
 */
export function internalError(error: unknown) {
    console.error('[api]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}
