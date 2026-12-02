import { NextRequest } from 'next/server';
import { proxyAnnouncements } from './proxy';

export const GET = (req: NextRequest) => proxyAnnouncements(req, 'GET', '/list');
export const POST = (req: NextRequest) => proxyAnnouncements(req, 'POST', '');
