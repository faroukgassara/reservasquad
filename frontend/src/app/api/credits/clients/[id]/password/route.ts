import { NextRequest, NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Admin sets a client's student-space password (the backend checks the role). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        if (!UUID.test(id)) {
            return NextResponse.json({ error: 'Invalid client id' }, { status: 400 });
        }
        const body = await req.json();
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const authorization = req.headers.get('authorization') ?? undefined;
        const apiRes = await api.post(
            `/backoffice/credit/clients/${id}/password`,
            { password: typeof body?.password === 'string' ? body.password : '' },
            await CommonFunction.createHeaders({ customToken: authorization }),
        );
        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch {
        // No error details: this request carries a password.
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
