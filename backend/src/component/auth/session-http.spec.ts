import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Controller, Get, INestApplication, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { CommonFunctionService } from 'src/common/common-services/common-function';
import { Public } from 'src/common/decorator/public.decorator';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { EJwtStrategy } from 'src/enum/common.enum';
import { PrismaService } from 'src/prisma/prisma.service';
import { JwtAccessStrategy } from './jwt-access.strategy';
import { JwtRefreshStrategy } from './jwt-refresh.strategy';

// A real Nest app with the real guard, strategies and token generator; only the database is faked.
const ENV = {
  JWT_SECRET: 'http-test-access-secret',
  JWT_SECRET_EXPIRES_IN: '1h',
  JWT_REFRESH_SECRET: 'http-test-refresh-secret',
  JWT_REFRESH_SECRET_EXPIRES_IN: '7d',
};

const account = {
  id: 'u1',
  email: 'admin@x.tn',
  firstName: 'Ada',
  lastName: 'Admin',
  role: 'ADMIN',
  status: 'ACTIVE',
  tokenVersion: 0,
  deletedAt: null,
  archivedAt: null,
};

@Controller('probe')
class ProbeController {
  @Get('page')
  page() {
    return { ok: true };
  }

  @Post('refresh')
  @Public(false, EJwtStrategy.refreshToken)
  refresh() {
    return { ok: true };
  }
}

describe('sessions over HTTP', () => {
  const previous = { ...process.env };
  let app: INestApplication;
  let tokens: { access_token: string; refresh_token: string };

  beforeAll(async () => {
    Object.assign(process.env, ENV);
    const config = { get: () => ENV };
    const moduleRef = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [ProbeController],
      providers: [
        JwtAccessStrategy,
        JwtRefreshStrategy,
        { provide: ConfigService, useValue: config },
        { provide: PrismaService, useValue: { user: { findUnique: async () => ({ ...account }) } } },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    tokens = new CommonFunctionService(config as never, {} as never, new JwtService()).generateToken(account);
  });

  afterAll(async () => {
    process.env = previous;
    await app.close();
  });

  const page = (token: string) => request(app.getHttpServer()).get('/probe/page').set('Authorization', `Bearer ${token}`);
  const refresh = (token: string) =>
    request(app.getHttpServer()).post('/probe/refresh').set('Authorization', `Bearer ${token}`);

  it('signed in: the access token opens pages, the refresh token only renews', async () => {
    expect((await page(tokens.access_token)).status).toBe(200);
    expect((await refresh(tokens.refresh_token)).status).toBe(201);
    expect((await page(tokens.refresh_token)).status).toBe(401);
    expect((await refresh(tokens.access_token)).status).toBe(401);
  });

  it('after a password reset, logout or deactivation, neither stolen token opens a page', async () => {
    account.tokenVersion += 1;
    expect((await page(tokens.access_token)).status).toBe(401);
    expect((await page(tokens.refresh_token)).status).toBe(401);
  });
});
