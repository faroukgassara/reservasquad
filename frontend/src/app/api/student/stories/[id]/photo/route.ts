import { NextRequest, NextResponse } from 'next/server';
import { internalError } from '@/lib/server-error';
import { forwardToApi } from '@/lib/story-proxy';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await context.params;
        if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ message: 'Invalid id' }, { status: 400 });
        return await forwardToApi(req, `/student/stories/${id}/photo`);
    } catch (error: unknown) {
        return internalError(error);
    }
}
