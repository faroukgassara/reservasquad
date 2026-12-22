import { describe, expect, it } from '@jest/globals';
import { JwtService } from '@nestjs/jwt';
import * as express from 'express';
import * as request from 'supertest';
import { apiRateLimit, isAllowedOrigin, isLocalDevelopment } from './api-protection';

const LIVE = { ENVIRONMENT: 'production', FRONT_URL: 'https://app.example.com' };
const LOCAL = { ENVIRONMENT: 'development', FRONT_URL: 'http://localhost:3000' };

describe('isLocalDevelopment', () => {
  it('is true only for development on a local address', () => {
    expect(isLocalDevelopment(LOCAL)).toBe(true);
    expect(isLocalDevelopment(LIVE)).toBe(false);
    expect(isLocalDevelopment({})).toBe(false);
  });

  it('is false on a server whose copied .env still says development', () => {
    expect(isLocalDevelopment({ ...LIVE, ENVIRONMENT: 'development' })).toBe(false);
  });
});

describe('isAllowedOrigin', () => {
  it('accepts our web app and calls without an origin', () => {
    expect(isAllowedOrigin('https://app.example.com', { ...LIVE, FRONT_URL: 'https://app.example.com/' })).toBe(true);
    expect(isAllowedOrigin(undefined, LIVE)).toBe(true);
  });

  it('refuses every other website', () => {
    expect(isAllowedOrigin('https://evil.example', LIVE)).toBe(false);
    expect(isAllowedOrigin('https://app.example.com.evil.example', LIVE)).toBe(false);
    expect(isAllowedOrigin('http://app.example.com', LIVE)).toBe(false);
    expect(isAllowedOrigin('https://evil.example', {})).toBe(false);
  });

  it('stays open in local development', () => {
    expect(isAllowedOrigin('http://192.168.1.20:3000', LOCAL)).toBe(true);
  });
});

describe('apiRateLimit', () => {
  const secret = 'test-secret';
  const jwt = new JwtService({});
  const bearer = (id: string, key = secret) => `Bearer ${jwt.sign({ id }, { secret: key })}`;
  const app = () => {
    const server = express();
    server.use(apiRateLimit({ signedIn: 2, anonymous: 3 }, secret));
    server.get(['/x', '/health'], (_req, res) => void res.json({ ok: true }));
    return server;
  };
  const statuses = async (server: express.Express, headers: Record<string, string>[], path = '/x') => {
    const seen: number[] = [];
    for (const h of headers) seen.push((await request(server).get(path).set(h)).status);
    return seen;
  };

  it('counts each account on its own, even behind one address', async () => {
    const a = { Authorization: bearer('a') };
    const b = { Authorization: bearer('b') };
    expect(await statuses(app(), [a, a, a, b, b, b])).toEqual([200, 200, 429, 200, 200, 429]);
  });

  it('counts made-up tokens together, by address', async () => {
    const fakes = ['1', '2', '3', '4'].map((id) => ({ Authorization: bearer(id, 'wrong-secret') }));
    expect(await statuses(app(), fakes)).toEqual([200, 200, 200, 429]);
  });

  it('never refuses the health check', async () => {
    expect(await statuses(app(), [{}, {}, {}, {}, {}], '/health')).toEqual([200, 200, 200, 200, 200]);
  });
});
