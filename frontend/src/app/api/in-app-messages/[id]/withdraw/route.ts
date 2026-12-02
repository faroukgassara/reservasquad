import { NextRequest, NextResponse } from 'next/server';
import { proxyInAppMessages } from '../../proxy';

const ID_PATTERN = /^[0-9a-f-]{36}$/i;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!ID_PATTERN.test(id)) return NextResponse.json({ message: 'Invalid id' }, { status: 400 });
    return proxyInAppMessages(req, 'POST', `/${id}/withdraw`);
}
