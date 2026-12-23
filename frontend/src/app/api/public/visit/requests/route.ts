import { NextRequest } from 'next/server';
import { internalError } from '@/lib/server-error';
import { forwardToApi } from '@/lib/story-proxy';

/** A visit request sent from the public page. The API checks and limits it. */
export async function POST(req: NextRequest) {
    try {
        return await forwardToApi(req, '/public/visit/requests');
    } catch (error: unknown) {
        return internalError(error);
    }
}
