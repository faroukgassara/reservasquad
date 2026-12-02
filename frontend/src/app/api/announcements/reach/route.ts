import { NextRequest } from 'next/server';
import { proxyAnnouncements } from '../proxy';

export const POST = (req: NextRequest) => proxyAnnouncements(req, 'POST', '/reach');
