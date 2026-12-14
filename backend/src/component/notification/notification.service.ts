import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ENotificationType, ERole, EStatus, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationGateway } from './notification.gateway';

interface NotifyInput {
  type: ENotificationType;
  title: string;
  body?: string;
  data?: Prisma.InputJsonValue;
}

/** Types written for the student-space inbox (not the staff bell). */
export const STUDENT_INBOX_TYPES: readonly ENotificationType[] = [
  ENotificationType.STUDENT_POINTS_EARNED,
  ENotificationType.STUDENT_REFERRAL_REWARD,
  ENotificationType.STUDENT_FEEDBACK_UPDATE,
  ENotificationType.STUDENT_REWARD_READY,
  ENotificationType.STUDENT_DEMI_JOUR_END,
  ENotificationType.STUDENT_ANNOUNCEMENT,
  ENotificationType.STUDENT_PASS_ENDING,
  ENotificationType.STUDENT_ORDER_READY,
  ENotificationType.STUDENT_ROOM_CHANGED,
] as const;

const STAFF_INBOX_TYPES: readonly ENotificationType[] = [
  ENotificationType.PROFESSOR_RESERVATION_CREATED,
  ENotificationType.STUDENT_PASS_APPLIED,
  ENotificationType.STUDENT_BUVETTE_ORDER,
  ENotificationType.STUDENT_REWARD_REDEEMED,
  ENotificationType.STUDENT_FEEDBACK_SUBMITTED,
  ENotificationType.STUDENT_ROOM_BOOKED,
  ENotificationType.STUDENT_STORY_REPORTED,
] as const;

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly gateway: NotificationGateway,
  ) {}

  /** Stores a notification for every active staff member (ADMIN / USER) and pushes it in real time. */
  async notifyStaff(input: NotifyInput) {
    await this.notifyRoles([ERole.ADMIN, ERole.USER], input);
  }

  /** Same as notifyStaff, for active admins only. */
  async notifyAdmins(input: NotifyInput) {
    await this.notifyRoles([ERole.ADMIN], input);
  }

  /**
   * One student inbox row. Never throws — a failed write must not block the action
   * (sale, feedback reply, announcement) that triggered the message.
   */
  async notifyStudent(userId: string, input: NotifyInput): Promise<void> {
    try {
      await this.prismaService.notification.create({
        data: {
          userId,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          data: input.data ?? Prisma.JsonNull,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to store student inbox for ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async notifyRoles(roles: ERole[], input: NotifyInput) {
    try {
      const staff = await this.prismaService.user.findMany({
        where: {
          role: { in: roles },
          status: EStatus.ACTIVE,
          deletedAt: null,
          archivedAt: null,
        },
        select: { id: true },
      });
      if (staff.length === 0) {
        this.logger.warn(`notifyRoles(${roles.join(',')}): no active staff to notify for ${input.type}`);
        return;
      }

      const rows = staff.map((user) => ({
        userId: user.id,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        data: input.data ?? Prisma.JsonNull,
      }));

      let created: { id: string; userId: string; type: ENotificationType; title: string; body: string | null; data: Prisma.JsonValue; readAt: Date | null; createdAt: Date }[];
      try {
        created = await this.prismaService.notification.createManyAndReturn({ data: rows });
      } catch (error) {
        // Some drivers/environments flake on createManyAndReturn — fall back so the till still rings.
        this.logger.warn(
          `createManyAndReturn failed for ${input.type}; falling back to create()`,
          error instanceof Error ? error.message : String(error),
        );
        created = [];
        for (const row of rows) {
          created.push(await this.prismaService.notification.create({ data: row }));
        }
      }

      for (const notification of created) {
        this.gateway.emitToUser(notification.userId, notification);
      }
      // Bell list refresh even if a per-user socket room was missed on this instance.
      this.gateway.emitStaffRefresh();
    } catch (error) {
      // A failed notification must never roll back the action that triggered it.
      this.logger.error('Failed to notify staff', error instanceof Error ? error.stack : String(error));
    }
  }

  async list(userId: string, page: number, perPage: number, unreadOnly: boolean) {
    return this.listScoped(userId, page, perPage, unreadOnly, [...STAFF_INBOX_TYPES]);
  }

  async listStudent(userId: string, page: number, perPage: number, unreadOnly: boolean) {
    return this.listScoped(userId, page, perPage, unreadOnly, [...STUDENT_INBOX_TYPES]);
  }

  private async listScoped(
    userId: string,
    page: number,
    perPage: number,
    unreadOnly: boolean,
    types: ENotificationType[],
  ) {
    const where: Prisma.NotificationWhereInput = {
      userId,
      type: { in: types },
      ...(unreadOnly && { readAt: null }),
    };
    const [items, total, unread] = await Promise.all([
      this.prismaService.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prismaService.notification.count({ where }),
      this.prismaService.notification.count({ where: { userId, type: { in: types }, readAt: null } }),
    ]);
    return { data: items, meta: { total, page, perPage, unread } };
  }

  async unreadCount(userId: string) {
    return this.unreadCountScoped(userId, [...STAFF_INBOX_TYPES]);
  }

  async unreadCountStudent(userId: string) {
    return this.unreadCountScoped(userId, [...STUDENT_INBOX_TYPES]);
  }

  private async unreadCountScoped(userId: string, types: ENotificationType[]) {
    const count = await this.prismaService.notification.count({
      where: { userId, type: { in: types }, readAt: null },
    });
    return { count };
  }

  async markRead(userId: string, id: string) {
    return this.markReadScoped(userId, id, [...STAFF_INBOX_TYPES]);
  }

  async markReadStudent(userId: string, id: string) {
    return this.markReadScoped(userId, id, [...STUDENT_INBOX_TYPES]);
  }

  private async markReadScoped(userId: string, id: string, types: ENotificationType[]) {
    const result = await this.prismaService.notification.updateMany({
      where: { id, userId, type: { in: types }, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count === 0) {
      const exists = await this.prismaService.notification.findFirst({
        where: { id, userId, type: { in: types } },
      });
      if (!exists) throw new NotFoundException('Notification not found');
    }
    return { id };
  }

  async markAllRead(userId: string) {
    return this.markAllReadScoped(userId, [...STAFF_INBOX_TYPES]);
  }

  async markAllReadStudent(userId: string) {
    return this.markAllReadScoped(userId, [...STUDENT_INBOX_TYPES]);
  }

  private async markAllReadScoped(userId: string, types: ENotificationType[]) {
    const result = await this.prismaService.notification.updateMany({
      where: { userId, type: { in: types }, readAt: null },
      data: { readAt: new Date() },
    });
    return { count: result.count };
  }
}
