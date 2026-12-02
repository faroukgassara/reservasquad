import { NextRequest } from 'next/server';
import { proxyInAppMessages } from './proxy';

export const GET = (req: NextRequest) => proxyInAppMessages(req, 'GET', '/list');
export const POST = (req: NextRequest) => proxyInAppMessages(req, 'POST', '');
