import { JwtService } from '@nestjs/jwt';
import type { Request, RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const WINDOW_MS = 60_000;
/** One signed-in account: far above a busy till, which polls and scans all day. */
export const SIGNED_IN_LIMIT = 600;
/**
 * One address without a valid session. Sign-ins, the menu and pass cards of every visitor reach
 * this API through the Next.js server, and so may share one address: keep this generous.
 */
export const ANONYMOUS_LIMIT = 1200;

function frontUrl(env: NodeJS.ProcessEnv): URL | null {
  try {
    return new URL((env.FRONT_URL ?? '').trim());
  } catch {
    return null;
  }
}

/**
 * A developer's machine. ENVIRONMENT alone is not enough: a server set up from a copied .env would
 * still say "development", but its FRONT_URL is the public address.
 */
export function isLocalDevelopment(env: NodeJS.ProcessEnv = process.env): boolean {
  const url = frontUrl(env);
  return env.ENVIRONMENT?.trim() === 'development' && url !== null && LOCAL_HOSTS.has(url.hostname);
}

/** Only our own web app may read API answers from a browser. Local development stays open (phone on the LAN). */
export function isAllowedOrigin(origin: string | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  // No Origin header: the Next.js server, a health check, a same-origin page.
  if (!origin || isLocalDevelopment(env)) return true;
  return origin === frontUrl(env)?.origin;
}

/** Read at each request, because gateways are declared before .env is loaded. */
export const corsOptions = {
  origin: (origin: string | undefined, done: (error: Error | null, allow?: boolean) => void) =>
    done(null, isAllowedOrigin(origin)),
};

/** The account behind a valid access token, or null. A made-up token never gets its own counter. */
export function signedInUserId(req: Pick<Request, 'headers'>, jwt: JwtService, secret?: string): string | null {
  const header = req.headers.authorization;
  if (!secret || !header?.startsWith('Bearer ')) return null;
  try {
    return jwt.verify<{ id?: string }>(header.slice(7), { secret }).id ?? null;
  } catch {
    return null;
  }
}

export function apiRateLimit(
  limits: { signedIn?: number; anonymous?: number } = {},
  secret: string | undefined = process.env.JWT_SECRET,
): RequestHandler {
  const jwt = new JwtService({});
  const userOf = (req: Request) => signedInUserId(req, jwt, secret);
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: (req) =>
      userOf(req) ? (limits.signedIn ?? SIGNED_IN_LIMIT) : (limits.anonymous ?? ANONYMOUS_LIMIT),
    keyGenerator: (req) => {
      const user = userOf(req);
      return user ? `user:${user}` : `ip:${req.ip}`;
    },
    // Uptime checks must not be refused because the server is busy.
    skip: (req) => req.path === '/health',
    standardHeaders: true,
    legacyHeaders: false,
    message: { statusCode: 429, message: 'Too many requests, please slow down.' },
  });
}
