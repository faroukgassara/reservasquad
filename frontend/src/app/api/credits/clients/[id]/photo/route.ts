import { NextRequest, NextResponse } from 'next/server';
import { internalError } from '@/lib/server-error';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Admin replaces a client's profile photo (the backend checks the role). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        if (!UUID.test(id)) {
            return NextResponse.json({ error: 'Invalid client id' }, { status: 400 });
        }
        const authorization = req.headers.get('authorization') ?? undefined;
        const file = (await req.formData()).get('file');
        if (!file) {
            return NextResponse.json({ message: 'Aucun fichier fourni' }, { status: 400 });
        }
        const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
        const forward = new FormData();
        forward.append('file', file);
        const backendRes = await fetch(`${backendUrl}/backoffice/credit/clients/${id}/photo`, {
            method: 'POST',
            headers: authorization ? { Authorization: authorization } : {},
            body: forward,
        });
        return NextResponse.json(await backendRes.json(), { status: backendRes.status });
    } catch (error: unknown) {
        return internalError(error);
    }
}
