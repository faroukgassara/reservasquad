import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MESSAGE_KEEP_MS, REPORT_CONTEXT } from './message.rules';

const NAME = { select: { firstName: true, lastName: true } } as const;
const fullName = (person: { firstName: string; lastName: string }) => `${person.firstName} ${person.lastName}`.trim();

/** Staff never read private messages, except the few around one a student reported. */
@Injectable()
export class MessageAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async summary() {
    const [settings, reported] = await Promise.all([
      this.prisma.messageSettings.findUnique({ where: { id: 'default' } }),
      this.prisma.messageReport.count({ where: { handledAt: null } }),
    ]);
    return { open: settings?.open ?? true, reported };
  }

  /** Who and why; the words only appear when a report is opened, which is written down. */
  async reports() {
    const rows = await this.prisma.messageReport.findMany({
      where: { handledAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        reason: true,
        createdAt: true,
        client: NAME,
        message: { select: { senderId: true, sender: { select: { ...NAME.select, messageMember: { select: { blockedAt: true } } } } } },
      },
    });
    return rows.map(({ client, message, ...row }) => ({
      ...row,
      reporter: fullName(client),
      sender: fullName(message.sender),
      senderClientId: message.senderId,
      senderBlocked: Boolean(message.sender.messageMember?.blockedAt),
    }));
  }

  async openReport(id: string, actorId?: string) {
    const report = await this.prisma.messageReport.findFirst({
      where: { id, handledAt: null },
      select: { message: { select: { id: true, conversationId: true, senderId: true, sentAt: true, text: true } } },
    });
    if (!report) throw new NotFoundException('Report not found');
    const { message } = report;
    const earlier = await this.prisma.message.findMany({
      where: {
        conversationId: message.conversationId,
        OR: [{ sentAt: { lt: message.sentAt } }, { sentAt: message.sentAt, id: { lt: message.id } }],
      },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      take: REPORT_CONTEXT,
      select: { id: true, senderId: true, sentAt: true, text: true },
    });
    await this.log(id, 'READ', 'Message signalé consulté', actorId);
    return {
      messages: [...earlier.reverse(), message].map((row) => ({
        id: row.id,
        text: row.text,
        sentAt: row.sentAt,
        fromSender: row.senderId === message.senderId,
        reported: row.id === message.id,
      })),
    };
  }

  async closeReport(id: string, actorId?: string): Promise<void> {
    const { count } = await this.prisma.messageReport.updateMany({ where: { id, handledAt: null }, data: { handledAt: new Date() } });
    if (count !== 1) throw new NotFoundException('Report not found');
    await this.log(id, 'UPDATE', 'Signalement de message classé', actorId);
  }

  async setBlocked(clientId: string, blocked: boolean, actorId?: string): Promise<void> {
    const client = await this.prisma.creditClient.findUnique({ where: { id: clientId }, ...NAME });
    if (!client) throw new NotFoundException('Student not found');
    const data = { blockedAt: blocked ? new Date() : null };
    await this.prisma.messageMember.upsert({ where: { clientId }, create: { clientId, ...data }, update: data });
    const name = fullName(client);
    await this.log(clientId, 'UPDATE', blocked ? `${name} ne peut plus écrire de messages` : `${name} peut de nouveau écrire des messages`, actorId);
  }

  async updateSettings({ open }: { open: boolean }, actorId?: string) {
    const data = { open, updatedById: actorId ?? null };
    await this.prisma.messageSettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...data }, update: data });
    await this.log('default', 'UPDATE', open ? 'Messages privés ouverts' : 'Messages privés fermés', actorId);
    return this.summary();
  }

  /** Job: messages live 90 days; a conversation under an open report waits for staff. */
  async purge(now = new Date()): Promise<void> {
    await this.prisma.message.deleteMany({
      where: {
        sentAt: { lt: new Date(now.getTime() - MESSAGE_KEEP_MS) },
        conversation: { is: { messages: { none: { reports: { some: { handledAt: null } } } } } },
      },
    });
    await this.prisma.conversation.deleteMany({
      where: { messages: { none: {} }, lastMessageAt: { lt: new Date(now.getTime() - MESSAGE_KEEP_MS) } },
    });
  }

  private log(entityId: string, action: 'READ' | 'UPDATE', summary: string, userId?: string) {
    return this.audit.log({ entityType: 'MESSAGE', entityId, action, summary, userId });
  }
}
