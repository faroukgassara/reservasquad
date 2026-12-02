import { describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { PrismaService } from 'src/prisma/prisma.service';
import { PUSH_SEND_TIMEOUT_MS, PushService } from './push.service';

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn(async () => ({ statusCode: 201 })),
}));

describe('PushService.sendToUser', () => {
  it('gives every push request a time limit, so one silent phone cannot hold up a send', async () => {
    const config = {
      get: () => ({ VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', VAPID_SUBJECT: 'mailto:a@b.c' }),
    } as unknown as ConfigService;
    const prisma = {
      pushSubscription: {
        findMany: async () => [{ id: 's1', endpoint: 'https://fcm.googleapis.com/x', p256dh: 'k', auth: 'a' }],
      },
    } as unknown as PrismaService;

    const result = await new PushService(prisma, config).sendToUser('u1', { title: 'T', body: 'B' });

    expect(result.sent).toBe(1);
    const options = (webpush.sendNotification as jest.Mock).mock.calls[0][2] as { timeout?: number };
    expect(PUSH_SEND_TIMEOUT_MS).toBe(10_000);
    expect(options.timeout).toBe(PUSH_SEND_TIMEOUT_MS);
  });
});
