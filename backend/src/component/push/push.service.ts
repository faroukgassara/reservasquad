import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { IEnv } from 'src/common/env/env';
import { ENotificationType, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { SubscribePushDto } from 'src/dto/push/push.dto';
import { NotificationGateway } from '../notification/notification.gateway';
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

const BROADCAST_BATCH = 10;

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly publicKey: string | null;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
    private readonly gateway: NotificationGateway,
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
   * For app events (points, réclamation reply, …): stores the student inbox row, then sends
   * push in the background. Inbox is written even when VAPID is off or every device fails.
   */
  notifyUser(userId: string | null | undefined, payload: PushPayload): void {
    if (!userId) return;
    void this.deliverQuietly(userId, payload);
  }

  /** Same as notifyUser, for a customer: reaches the student-space account linked to them, if any. */
  notifyClient(clientId: string | null | undefined, payload: PushPayload): void {
    if (!clientId) return;
    void this.prisma.creditClient
      .findFirst({
        where: { id: clientId, deletedAt: null },
        select: { user: { select: { id: true, deletedAt: true } } },
      })
      .then((client) => {
        if (client?.user && !client.user.deletedAt) return this.deliverQuietly(client.user.id, payload);
        return undefined;
      })
      .catch((error: unknown) => this.logFailure(error));
  }

  /** News for everyone with a student account: in their inbox, and on their phones. Never throws. */
  async notifyAllStudents(payload: PushPayload): Promise<void> {
    try {
      const students = await this.prisma.user.findMany({
        where: { role: 'STUDENT', status: 'ACTIVE', deletedAt: null, creditClient: { is: { deletedAt: null } } },
        select: { id: true },
      });
      // A few at a time, so a long list doesn't take every database connection.
      for (let i = 0; i < students.length; i += BROADCAST_BATCH) {
        await Promise.all(students.slice(i, i + BROADCAST_BATCH).map(({ id }) => this.deliverQuietly(id, payload)));
      }
    } catch (error: unknown) {
      this.logFailure(error);
    }
  }

  private async deliverQuietly(userId: string, payload: PushPayload) {
    await this.recordInbox(userId, payload);
    if (!this.publicKey) return;
    try {
      await this.sendPushOnly(userId, payload);
    } catch (error: unknown) {
      this.logFailure(error);
    }
  }

  private logFailure(error: unknown) {
    this.logger.warn(`Push notification not sent: ${error instanceof Error ? error.message : String(error)}`);
  }

  /**
   * Stores the student inbox (when `inboxType` is set), then pushes to every device.
   * Used by announcements / demi-jour cron — throws 503 when VAPID is missing.
   */
  async sendToUser(userId: string, payload: PushPayload): Promise<PushSendResult> {
    await this.recordInbox(userId, payload);
    this.assertConfigured();
    return this.sendPushOnly(userId, payload);
  }

  /** Student-space inbox history: survives missed / denied push, and shows at once in an open app. Never throws. */
  private async recordInbox(userId: string, payload: PushPayload): Promise<void> {
    if (!payload.inboxType) return;
    try {
      if (payload.replaceUnread && payload.tag) {
        await this.prisma.notification.deleteMany({
          where: { userId, readAt: null, data: { path: ['tag'], equals: payload.tag } },
        });
      }
      const saved = await this.prisma.notification.create({
        data: {
          userId,
          type: payload.inboxType as ENotificationType,
          title: payload.title,
          body: payload.body,
          data: {
            url: payload.url ?? null,
            tag: payload.tag ?? null,
          } as Prisma.InputJsonValue,
        },
      });
      this.gateway.emitToUser(userId, saved);
    } catch (error: unknown) {
      this.logger.error(
        `Student inbox not stored for ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Sends to every device of a user. Never throws for a single bad device. */
  private async sendPushOnly(userId: string, payload: PushPayload): Promise<PushSendResult> {
    const subscriptions = await this.prisma.pushSubscription.findMany({ where: { userId } });
    const result: PushSendResult = { devices: subscriptions.length, sent: 0, removed: 0, failed: 0 };
    const body = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url,
      tag: payload.tag,
    });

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
