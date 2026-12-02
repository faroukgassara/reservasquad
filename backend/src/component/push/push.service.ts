import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { IEnv } from 'src/common/env/env';
import { PrismaService } from 'src/prisma/prisma.service';
import { SubscribePushDto } from 'src/dto/push/push.dto';
import { isAllowedPushEndpoint, isExpiredSubscriptionStatus, PushPayload } from './push.rules';

export interface PushSendResult {
  /** Devices that had notifications turned on. */
  devices: number;
  sent: number;
  /** Subscriptions the push service reported as gone (deleted here). */
  removed: number;
  failed: number;
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly publicKey: string | null;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    const env = configService.get<IEnv>('env');
    const publicKey = env?.VAPID_PUBLIC_KEY?.trim();
    const privateKey = env?.VAPID_PRIVATE_KEY?.trim();
    const subject = env?.VAPID_SUBJECT?.trim();
    if (publicKey && privateKey && subject) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.publicKey = publicKey;
    } else {
      this.publicKey = null;
      this.logger.warn('Web Push is off: set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT');
    }
  }

  /** What the browser needs to subscribe; null when the server has no VAPID keys. */
  getPublicKey(): string | null {
    return this.publicKey;
  }

  private assertConfigured() {
    if (!this.publicKey) throw new ServiceUnavailableException('Push notifications are not configured on this server');
  }

  /** Saves (or moves to this user) the device's subscription. */
  async subscribe(userId: string, dto: SubscribePushDto, userAgent: string | undefined) {
    this.assertConfigured();
    if (!isAllowedPushEndpoint(dto.endpoint)) throw new BadRequestException('Unsupported push service');
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: dto.endpoint },
      create: {
        userId,
        endpoint: dto.endpoint,
        p256dh: dto.keys.p256dh,
        auth: dto.keys.auth,
        userAgent: userAgent?.slice(0, 300) ?? null,
      },
      // Same browser, maybe another account now (shared device): it follows whoever subscribed last.
      update: { userId, p256dh: dto.keys.p256dh, auth: dto.keys.auth, userAgent: userAgent?.slice(0, 300) ?? null },
    });
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    const removed = await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { removed: removed.count };
  }

  /** Sends to every device of a user. Never throws for a single bad device. */
  async sendToUser(userId: string, payload: PushPayload): Promise<PushSendResult> {
    this.assertConfigured();
    const subscriptions = await this.prisma.pushSubscription.findMany({ where: { userId } });
    const result: PushSendResult = { devices: subscriptions.length, sent: 0, removed: 0, failed: 0 };
    const body = JSON.stringify(payload);

    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            body,
            { TTL: 60 * 60 * 24, urgency: 'normal' },
          );
          result.sent += 1;
        } catch (error: unknown) {
          const statusCode = (error as { statusCode?: number }).statusCode;
          if (isExpiredSubscriptionStatus(statusCode)) {
            await this.prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
            result.removed += 1;
          } else {
            result.failed += 1;
            this.logger.warn(`Push to ${new URL(subscription.endpoint).host} failed (${statusCode ?? 'no status'})`);
          }
        }
      }),
    );
    return result;
  }

  /** Admin test button: pushes a test notification to the account linked to a customer. */
  async sendTestToClient(clientId: string) {
    this.assertConfigured();
    const client = await this.prisma.creditClient.findFirst({
      where: { id: clientId, deletedAt: null },
      select: { user: { select: { id: true, deletedAt: true } } },
    });
    if (!client) throw new NotFoundException('Client not found');
    if (!client.user || client.user.deletedAt) {
      return { hasAccount: false, devices: 0, sent: 0, removed: 0, failed: 0 };
    }
    const sent = await this.sendToUser(client.user.id, {
      title: 'Biblio Squad',
      body: 'Notification de test : si vous voyez ce message, les notifications fonctionnent sur cet appareil.',
      url: '/espace',
      tag: 'test',
    });
    return { hasAccount: true, ...sent };
  }
}
