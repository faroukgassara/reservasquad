import { NextRequest } from 'next/server';
import { proxyInAppMessages } from '../proxy';

export const GET = (req: NextRequest) => proxyInAppMessages(req, 'GET', '/audience');
