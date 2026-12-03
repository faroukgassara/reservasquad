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
    const where: Prisma.NotificationWhereInput = {
      userId,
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
      this.prismaService.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { data: items, meta: { total, page, perPage, unread } };
  }

  async unreadCount(userId: string) {
    const count = await this.prismaService.notification.count({ where: { userId, readAt: null } });
    return { count };
  }

  async markRead(userId: string, id: string) {
    const result = await this.prismaService.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count === 0) {
      const exists = await this.prismaService.notification.findFirst({ where: { id, userId } });
      if (!exists) throw new NotFoundException('Notification not found');
    }
    return { id };
  }

  async markAllRead(userId: string) {
    const result = await this.prismaService.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { count: result.count };
  }
}
