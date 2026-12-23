import { NextRequest, NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { internalError } from '@/lib/server-error';

export async function GET(req: NextRequest) {
    try {
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const date = req.nextUrl.searchParams.get('date') ?? '';
        const authorization = req.headers.get('authorization') ?? undefined;
        const apiRes = await api.get(
            `/backoffice/daily-income/till?${new URLSearchParams({ date })}`,
            await CommonFunction.createHeaders({ customToken: authorization }),
        );
        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch (error: unknown) {
        return internalError(error);
    }
}
