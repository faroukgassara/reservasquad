import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Controller, ForbiddenException, Get, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { requestLog } from './request-log';

@Controller('cards')
class CardsController {
  @Get(':token')
  read() {
    return 'ok';
  }

  @Get(':token/refused')
  refused() {
    throw new ForbiddenException();
  }
}

describe('request log', () => {
  let app: INestApplication;

  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  async function linesFor(path: string): Promise<string[]> {
    const module = await Test.createTestingModule({ controllers: [CardsController] }).compile();
    app = module.createNestApplication({ logger: false });
    app.use(requestLog);
    await app.listen(0, '127.0.0.1');
    const lines: string[] = [];
    jest.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => void lines.push(String(message)));
    await (await fetch(`${await app.getUrl()}${path}`)).text();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return lines;
  }

  it('prints method, route and status without the token or the query', async () => {
    const lines = await linesFor('/cards/secret-token?password=hidden');
    expect(lines).toEqual([expect.stringMatching(/^GET \/cards\/:token 200 \d+ms$/)]);
  });

  it('prints the status of a refusal', async () => {
    const lines = await linesFor('/cards/secret-token/refused');
    expect(lines).toEqual([expect.stringMatching(/^GET \/cards\/:token\/refused 403 \d+ms$/)]);
  });

  it('keeps an unknown address short', async () => {
    const lines = await linesFor('/nothing/secret-token');
    expect(lines).toEqual([expect.stringMatching(/^GET \(no route\) \/nothing 404 \d+ms$/)]);
  });
});
