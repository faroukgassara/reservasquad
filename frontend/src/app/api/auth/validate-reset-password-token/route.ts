import { NextResponse } from 'next/server';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { internalError } from '@/lib/server-error';

export async function POST(req: Request) {
    try {
        const api = new Api(process.env.NEXT_PUBLIC_API_URL);
        const { searchParams } = new URL(req.url);
        const lang = searchParams.get('lang') || 'en';
        const body = await req.json();

        const apiRes = await api.post(
            `/auth/validate-reset-password-token?lang=${lang}`,
            body,
            await CommonFunction.createHeaders({ withToken: false })
        );

        return NextResponse.json(apiRes.data, { status: apiRes.status });
    } catch (error: unknown) {
        return internalError(error);
    }
}
