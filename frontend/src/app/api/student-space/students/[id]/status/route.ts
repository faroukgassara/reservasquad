import { NextRequest, NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';

type RouteContext = { params: Promise<{ id: string }> };

const ID_PATTERN = /^[0-9a-f-]{36}$/i;

export async function PATCH(req: NextRequest, context: RouteContext) {
    try {
        const { id } = await context.params;
        if (!ID_PATTERN.test(id)) return NextResponse.json({ message: 'Invalid id' }, { status: 400 });
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const body = await req.json();
        const authorization = req.headers.get('authorization') ?? undefined;
        const apiRes = await api.patch(
            `/backoffice/espace/students/${id}/status`,
            body,
            await CommonFunction.createHeaders({ customToken: authorization }),
        );
        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return NextResponse.json({ error: 'Internal server error', details: message }, { status: 500 });
    }
}
