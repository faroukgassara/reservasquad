import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

/**
 * The route as it is declared ("/subscriptions/:id"), never the address that was called: addresses
 * can carry ids and card tokens. When nothing matched, only the first part of the address.
 */
function routeOf(req: Request): string {
  const path: unknown = req.route?.path;
  if (typeof path === 'string') return `${req.baseUrl}${path}`;
  return `(no route) /${req.path.split('/')[1] ?? ''}`;
}

/** One line per request: "GET /pos/sessions 200 34ms". Also covers the ones refused before a controller. */
export function requestLog(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  res.once('close', () => {
    const status = res.writableFinished ? String(res.statusCode) : 'aborted';
    logger.log(`${req.method} ${routeOf(req)} ${status} ${Date.now() - startedAt}ms`);
  });
  next();
}
