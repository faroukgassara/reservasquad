import { beforeAll, describe, expect, it } from '@jest/globals';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import * as passport from 'passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { EJwtStrategy } from 'src/enum/common.enum';
import { Public } from '../decorator/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

// The real passport strategies, with throwaway secrets and no database.
const ACCESS_SECRET = 'test-access-secret';
const REFRESH_SECRET = 'test-refresh-secret';

class Routes {
  normal() {}

  @Public(false, EJwtStrategy.refreshToken)
  refresh() {}

  @Public()
  open() {}
}

const accessToken = jwt.sign({ id: 'u1', role: 'ADMIN' }, ACCESS_SECRET);
const refreshToken = jwt.sign({ id: 'u1', role: 'ADMIN' }, REFRESH_SECRET);

function call(route: keyof Routes, token?: string) {
  const request: Record<string, unknown> = { headers: token ? { authorization: `Bearer ${token}` } : {} };
  const context = {
    getHandler: () => Routes.prototype[route],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
  const result = Promise.resolve(new JwtAuthGuard(new Reflector()).canActivate(context)) as Promise<boolean>;
  return { result, request };
}

describe('JwtAuthGuard: each kind of token opens only its own routes', () => {
  beforeAll(() => {
    const options = (secretOrKey: string) => ({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey });
    passport.use(EJwtStrategy.accessToken, new Strategy(options(ACCESS_SECRET), (p, done) => done(null, { ...p, via: 'access' })));
    passport.use(EJwtStrategy.refreshToken, new Strategy(options(REFRESH_SECRET), (p, done) => done(null, { ...p, via: 'refresh' })));
  });

  it('a normal route accepts an access token', async () => {
    const { result, request } = call('normal', accessToken);
    await expect(result).resolves.toBe(true);
    expect(request.user).toMatchObject({ via: 'access' });
  });

  it('a normal route refuses a refresh token (it skips the logout and deactivation checks)', async () => {
    await expect(call('normal', refreshToken).result).rejects.toThrow(UnauthorizedException);
  });

  it('the refresh route accepts a refresh token', async () => {
    const { result, request } = call('refresh', refreshToken);
    await expect(result).resolves.toBe(true);
    expect(request.user).toMatchObject({ via: 'refresh' });
  });

  it('the refresh route refuses an access token (it cannot be turned into a long session)', async () => {
    await expect(call('refresh', accessToken).result).rejects.toThrow(UnauthorizedException);
  });

  it('a database failure while checking the token is a server error, not "signed out"', async () => {
    const options = { jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: ACCESS_SECRET };
    const working = (passport as unknown as { _strategy(name: string): passport.Strategy })._strategy(EJwtStrategy.accessToken);
    passport.use(EJwtStrategy.accessToken, new Strategy(options, (_p, done) => done(new Error('database unreachable'))));
    try {
      await expect(call('normal', accessToken).result).rejects.toThrow('database unreachable');
    } finally {
      passport.use(EJwtStrategy.accessToken, working);
    }
  });

  it('refuses a normal route without a token, and lets public routes through', async () => {
    await expect(call('normal').result).rejects.toThrow(UnauthorizedException);
    await expect(call('open').result).resolves.toBe(true);
  });
});
