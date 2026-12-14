import { NextRequest, NextResponse } from 'next/server';
import { internalError } from '@/lib/server-error';
import { forwardToApi } from '@/lib/story-proxy';

async function handle(req: NextRequest, context: { params: Promise<{ path?: string[] }> }) {
    try {
        const { path = [] } = await context.params;
        if (!path.every((segment) => /^[A-Za-z0-9-]+$/.test(segment))) {
            return NextResponse.json({ message: 'Invalid path' }, { status: 400 });
        }
        return await forwardToApi(req, ['/backoffice/espace/stories', ...path].join('/') + req.nextUrl.search);
    } catch (error: unknown) {
        return internalError(error);
    }
}

export { handle as GET, handle as PATCH, handle as POST };
