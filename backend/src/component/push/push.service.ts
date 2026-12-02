import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { IEnv } from 'src/common/env/env';
import { PrismaService } from 'src/prisma/prisma.service';
import { SubscribePushDto } from 'src/dto/push/push.dto';
import { isAllowedPushEndpoint, isExpiredSubscriptionStatus, PushPayload } from './push.rules';

/** A push service that doesn't answer within this is counted as failed (sends wait for every phone). */
export const PUSH_SEND_TIMEOUT_MS = 10_000;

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

  /** Throws 503 when the server has no VAPID keys (callers that must tell the admin). */
  assertConfigured() {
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

  /**
   * For app events (points, réclamation reply, …): sends in the background, after the event is
   * saved. Does nothing when the server has no VAPID keys and never throws, so a push problem can
   * never fail or slow down the sale or update that triggered it.
   */
  notifyUser(userId: string | null | undefined, payload: PushPayload): void {
    if (!this.publicKey || !userId) return;
    void this.sendToUser(userId, payload).catch((error: unknown) => this.logFailure(error));
  }

  /** Same as notifyUser, for a customer: reaches the student-space account linked to them, if any. */
  notifyClient(clientId: string | null | undefined, payload: PushPayload): void {
    if (!this.publicKey || !clientId) return;
    void this.prisma.creditClient
      .findFirst({
        where: { id: clientId, deletedAt: null },
        select: { user: { select: { id: true, deletedAt: true } } },
      })
      .then((client) => {
        if (client?.user && !client.user.deletedAt) return this.sendToUser(client.user.id, payload);
        return undefined;
      })
      .catch((error: unknown) => this.logFailure(error));
  }

  private logFailure(error: unknown) {
    this.logger.warn(`Push notification not sent: ${error instanceof Error ? error.message : String(error)}`);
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
            { TTL: 60 * 60 * 24, urgency: 'normal', timeout: PUSH_SEND_TIMEOUT_MS },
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
}
