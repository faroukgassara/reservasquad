import { NextRequest, NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { internalError } from '@/lib/server-error';

export async function GET(req: NextRequest) {
    try {
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const { searchParams } = new URL(req.url);
        const queryString = searchParams.toString();
        const authorization = req.headers.get('authorization') ?? undefined;
        const listPath = queryString
            ? `/backoffice/credit/clients/deleted?${queryString}`
            : '/backoffice/credit/clients/deleted';
        const apiRes = await api.get(
            listPath,
            await CommonFunction.createHeaders({ customToken: authorization }),
        );
        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch (error: unknown) {
        return internalError(error);
    }
}
