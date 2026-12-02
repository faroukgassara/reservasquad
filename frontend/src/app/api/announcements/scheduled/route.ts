import { NextRequest } from 'next/server';
import { proxyAnnouncements } from '../proxy';

export const GET = (req: NextRequest) => proxyAnnouncements(req, 'GET', '/scheduled');
