import { NextRequest, NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';

export async function GET(req: NextRequest) {
    try {
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const queryString = new URL(req.url).searchParams.toString();
        const authorization = req.headers.get('authorization') ?? undefined;
        const listPath = queryString ? `/backoffice/feedback/list?${queryString}` : '/backoffice/feedback/list';
        const apiRes = await api.get(listPath, await CommonFunction.createHeaders({ customToken: authorization }));
        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return NextResponse.json({ error: 'Internal server error', details: message }, { status: 500 });
    }
}
