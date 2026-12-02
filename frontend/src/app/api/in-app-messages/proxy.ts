import { NextRequest, NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';

/** Forwards a Messages request to the backend (which checks the ADMIN role) and returns its answer. */
export async function proxyInAppMessages(req: NextRequest, method: 'GET' | 'POST', backendPath: string) {
    try {
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const headers = await CommonFunction.createHeaders({ customToken: req.headers.get('authorization') ?? undefined });
        const query = new URL(req.url).searchParams.toString();
        const path = `/backoffice/in-app-messages${backendPath}${query ? `?${query}` : ''}`;
        const apiRes = method === 'GET' ? await api.get(path, headers) : await api.post(path, await req.json(), headers);
        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return NextResponse.json({ error: 'Internal server error', details: message }, { status: 500 });
    }
}
