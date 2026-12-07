import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { sendCaughtError } from '../utils/caught-error.util';
import { ExceptionsFilter } from './exception.filter';

/** Unexpected failures are written to the log, and the caller learns nothing about the inside. */
const prismaError = Object.assign(new Error('Unique constraint failed on the fields: (`email`)'), {
  name: 'PrismaClientKnownRequestError',
  code: 'P2002',
  meta: { target: ['email'] },
});

function response() {
  const sent: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return res;
    },
    json(body: Record<string, unknown>) {
      sent.body = body;
      return res;
    },
    send(body: Record<string, unknown>) {
      sent.body = body;
      return res;
    },
  };
  return { res, sent };
}

const through = {
  'the global filter': (error: unknown, res: unknown) =>
    new ExceptionsFilter().catch(error, {
      switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ method: 'POST', url: '/x?token=secret' }) }),
    } as never),
  'a controller catch': (error: unknown, res: unknown) => sendCaughtError(res as never, error),
};

describe.each(Object.entries(through))('server errors through %s', (_name, handle) => {
  const logged = () => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  it('hides the details and records them', () => {
    const log = logged();
    const { res, sent } = response();

    handle(prismaError, res);

    expect(sent.status).toBe(500);
    expect(JSON.stringify(sent.body)).not.toMatch(/P2002|email|Unique|meta/);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0])).toContain('Unique constraint');
    log.mockRestore();
  });

  it('keeps the message of a refusal written for the user', () => {
    const log = logged();
    const { res, sent } = response();

    handle(new BadRequestException('Only paid orders can be refunded'), res);

    expect(sent.status).toBe(400);
    expect(JSON.stringify(sent.body)).toContain('Only paid orders can be refunded');
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('keeps the message of a deliberate 503, and records it', () => {
    const log = logged();
    const { res, sent } = response();

    handle(new ServiceUnavailableException('Mail is down'), res);

    expect(sent.status).toBe(503);
    expect(JSON.stringify(sent.body)).toContain('Mail is down');
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
