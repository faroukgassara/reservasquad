import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { EStoryReportReason, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { messagePush, messageTag } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { publicName } from '../story/story.rules';
import { studentClientId } from '../story/story-student';
import { StoryService } from '../story/story.service';
import { lockClientRow } from '../student/student-points.service';
import {
  cleanMessage,
  MESSAGES_PER_MINUTE,
  otherSide,
  pairOf,
  readAtOf,
  readMark,
  REQUESTS_PER_DAY,
  stateFor,
} from './message.rules';

type Db = Prisma.TransactionClient | PrismaService;

const DAY_MS = 24 * 3_600_000;
const PAGE = 50;
const INBOX_MAX = 100;
const REPORTS_PER_DAY = 10;

const CLOSED = 'Messages are closed for now';
const STOPPED = 'You can no longer write messages';
const TURNED_OFF = 'Turn your messages on first';
/** The same words for a block, a closed account or a choice: the reason is the other person's business. */
const UNAVAILABLE = 'This student does not receive messages';
const WAITING = 'Wait for their answer before writing again';

const PERSON = { select: { firstName: true, lastName: true, user: { select: { imageUrl: true } } } } as const;

/** Before writing: what the button of a story should offer. */
export type WriteState = 'ready' | 'waiting' | 'closed' | 'stopped' | 'off' | 'unavailable';

@Injectable()
export class MessageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stories: StoryService,
    private readonly push: PushService,
    private readonly notifications: NotificationService,
  ) {}

  async overview(userId: string) {
    const me = await studentClientId(this.prisma, userId);
    const [rows, unread, member, open, blocks] = await Promise.all([
      this.prisma.conversation.findMany({
        where: this.listed(me),
        orderBy: { lastMessageAt: 'desc' },
        take: INBOX_MAX,
        include: {
          clientA: PERSON,
          clientB: PERSON,
          messages: { orderBy: [{ sentAt: 'desc' }, { id: 'desc' }], take: 1, select: { text: true, senderId: true } },
        },
      }),
      this.unreadByConversation(me),
      this.prisma.messageMember.findUnique({ where: { clientId: me } }),
      this.isOpen(this.prisma),
      this.prisma.studentBlock.findMany({
        where: { clientId: me },
        orderBy: { createdAt: 'desc' },
        select: { id: true, blocked: { select: { firstName: true, lastName: true } } },
      }),
    ]);
    return {
      open,
      stopped: Boolean(member?.blockedAt),
      accepts: member?.accepts ?? true,
      conversations: rows.map((row) => ({
        ...this.summary(row, me),
        lastText: row.messages[0]?.text ?? '',
        lastMine: row.messages[0]?.senderId === me,
        lastMessageAt: row.lastMessageAt,
        unread: unread.get(row.id) ?? 0,
      })),
      blocked: blocks.map(({ id, blocked }) => ({ id, name: publicName(blocked) })),
    };
  }

  /** Conversations with something new, for the badge. */
  async unread(userId: string) {
    const me = await studentClientId(this.prisma, userId);
    const unread = await this.unreadByConversation(me);
    if (unread.size === 0) return { count: 0 };
    return { count: await this.prisma.conversation.count({ where: { AND: [this.listed(me), { id: { in: [...unread.keys()] } }] } }) };
  }

  /** Asked when the writing panel opens on a story, so nobody writes a message that cannot leave. */
  async check(userId: string, storyId: string) {
    const me = await studentClientId(this.prisma, userId);
    const other = await this.stories.authorToWriteTo(me, storyId);
    const [person, row, refusal] = await Promise.all([
      this.prisma.creditClient.findUniqueOrThrow({ where: { id: other }, select: { firstName: true, lastName: true } }),
      this.prisma.conversation.findUnique({ where: { clientAId_clientBId: pairOf(me, other) } }),
      this.refusal(this.prisma, me, other),
    ]);
    const waiting = row !== null && stateFor(row, me) === 'waiting';
    return {
      name: publicName(person),
      state: (refusal?.state ?? (waiting ? 'waiting' : 'ready')) as WriteState,
      conversationId: row?.id ?? null,
      isNew: row === null,
    };
  }

  /** Writes to the author of a story: the only way a conversation starts. */
  async reply(userId: string, storyId: string, text: string) {
    const me = await studentClientId(this.prisma, userId);
    const other = await this.stories.authorToWriteTo(me, storyId);
    return this.deliver(me, other, text, { storyId });
  }

  async send(userId: string, id: string, text: string) {
    const me = await studentClientId(this.prisma, userId);
    const row = await this.mine(this.prisma, me, id);
    return this.deliver(me, otherSide(row, me), text, {});
  }

  private async deliver(me: string, other: string, raw: string, { storyId }: { storyId?: string }) {
    const text = cleanMessage(raw);
    if (!text) throw new BadRequestException('Write something first');
    const sent = await this.prisma.$transaction(async (tx) => {
      await this.lockPair(tx, me, other);
      const refusal = await this.refusal(tx, me, other);
      if (refusal) throw new ForbiddenException(refusal.message);
      const now = new Date();
      const lately = await tx.message.count({ where: { senderId: me, sentAt: { gt: new Date(now.getTime() - 60_000) } } });
      if (lately >= MESSAGES_PER_MINUTE) throw new BadRequestException('Too many messages: wait a minute');

      let row = await tx.conversation.findUnique({ where: { clientAId_clientBId: pairOf(me, other) } });
      if (!row) {
        const today = await tx.conversation.count({ where: { startedById: me, createdAt: { gt: new Date(now.getTime() - DAY_MS) } } });
        if (today >= REQUESTS_PER_DAY) throw new BadRequestException(`You can write to ${REQUESTS_PER_DAY} new people a day`);
        row = await tx.conversation.create({ data: { ...pairOf(me, other), startedById: me } });
      } else if (stateFor(row, me) === 'waiting') {
        throw new BadRequestException(WAITING);
      }
      const answers = stateFor(row, me) === 'request';
      const message = await tx.message.create({ data: { conversationId: row.id, senderId: me, text, storyId, sentAt: now } });
      row = await tx.conversation.update({
        where: { id: row.id },
        data: { lastMessageAt: now, ...readMark(row, me, now), ...(answers && { acceptedAt: now, declinedAt: null }) },
      });
      const person = await tx.creditClient.findUniqueOrThrow({ where: { id: me }, select: { firstName: true, lastName: true } });
      return { id: message.id, conversationId: row.id, isRequest: row.acceptedAt === null, name: publicName(person) };
    });
    this.push.notifyClient(other, messagePush(sent.conversationId, sent.name, sent.isRequest));
    return { id: sent.id, conversationId: sent.conversationId };
  }

  async thread(userId: string, id: string, before?: string) {
    const me = await studentClientId(this.prisma, userId);
    const other = otherSide(await this.mine(this.prisma, me, id), me);
    const from = before
      ? await this.prisma.message.findFirst({ where: { id: before, conversationId: id }, select: { id: true, sentAt: true } })
      : null;
    if (before && !from) throw new NotFoundException('Message not found');
    const messages = this.prisma.message.findMany({
      where: {
        conversationId: id,
        ...(from && { OR: [{ sentAt: { lt: from.sentAt } }, { sentAt: from.sentAt, id: { lt: from.id } }] }),
      },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      take: PAGE + 1,
      select: { id: true, text: true, sentAt: true, senderId: true, storyId: true },
    });
    const [row, found, refusal] = await Promise.all([
      this.prisma.conversation.findUniqueOrThrow({ where: { id }, include: { clientA: PERSON, clientB: PERSON } }),
      messages,
      this.refusal(this.prisma, me, other),
    ]);
    return {
      ...this.summary(row, me),
      cannotWrite: refusal?.state ?? null,
      hasMore: found.length > PAGE,
      messages: found
        .slice(0, PAGE)
        .reverse()
        .map(({ senderId, storyId, ...message }) => ({ ...message, mine: senderId === me, aboutStory: storyId !== null })),
    };
  }

  /** Everything up to this message has been seen. */
  async read(userId: string, id: string, messageId: string): Promise<void> {
    const me = await studentClientId(this.prisma, userId);
    const row = await this.mine(this.prisma, me, id);
    const message = await this.prisma.message.findFirst({ where: { id: messageId, conversationId: id }, select: { sentAt: true } });
    if (!message) throw new NotFoundException('Message not found');
    if ((readAtOf(row, me)?.getTime() ?? 0) < message.sentAt.getTime()) {
      await this.prisma.conversation.update({ where: { id }, data: readMark(row, me, message.sentAt) });
    }
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, data: { path: ['tag'], equals: messageTag(id) } },
      data: { readAt: new Date() },
    });
  }

  async accept(userId: string, id: string): Promise<void> {
    await this.answerRequest(userId, id, { acceptedAt: new Date(), declinedAt: null });
  }

  async decline(userId: string, id: string): Promise<void> {
    await this.answerRequest(userId, id, { declinedAt: new Date() });
  }

  private async answerRequest(userId: string, id: string, data: Prisma.ConversationUpdateManyMutationInput) {
    const me = await studentClientId(this.prisma, userId);
    const { count } = await this.prisma.conversation.updateMany({
      where: { AND: [this.listed(me), { id, acceptedAt: null, startedById: { not: me } }] },
      data,
    });
    if (count !== 1) throw new NotFoundException('Conversation not found');
  }

  async block(userId: string, id: string): Promise<void> {
    const me = await studentClientId(this.prisma, userId);
    const other = otherSide(await this.mine(this.prisma, me, id), me);
    await this.prisma.$transaction(async (tx) => {
      await this.lockPair(tx, me, other);
      await this.cut(tx, me, other);
    });
  }

  async unblock(userId: string, blockId: string): Promise<void> {
    const me = await studentClientId(this.prisma, userId);
    await this.prisma.studentBlock.deleteMany({ where: { id: blockId, clientId: me } });
  }

  async setAccepts(userId: string, accepts: boolean): Promise<void> {
    const clientId = await studentClientId(this.prisma, userId);
    await this.prisma.messageMember.upsert({ where: { clientId }, create: { clientId, accepts }, update: { accepts } });
  }

  /** Tells staff about one message, and blocks its sender for me. */
  async report(userId: string, id: string, messageId: string, reason: EStoryReportReason): Promise<void> {
    const me = await studentClientId(this.prisma, userId);
    const other = otherSide(await this.mine(this.prisma, me, id), me);
    await this.prisma.$transaction(async (tx) => {
      await this.lockPair(tx, me, other);
      const message = await tx.message.findFirst({ where: { id: messageId, conversationId: id, senderId: other }, select: { id: true } });
      if (!message) throw new NotFoundException('Message not found');
      const today = await tx.messageReport.count({ where: { clientId: me, createdAt: { gt: new Date(Date.now() - DAY_MS) } } });
      if (today >= REPORTS_PER_DAY) throw new BadRequestException('Too many reports today: talk to the reception');
      const again = { reason, handledAt: null };
      await tx.messageReport.upsert({
        where: { messageId_clientId: { messageId, clientId: me } },
        create: { messageId, clientId: me, reason },
        update: again,
      });
      await this.cut(tx, me, other);
    });
    await this.notifications.notifyAdmins({
      type: 'STUDENT_STORY_REPORTED',
      title: 'Message signalé',
      body: 'Un étudiant a signalé un message privé.',
      data: { message: true, reason },
    });
  }

  private cut(tx: Prisma.TransactionClient, me: string, other: string) {
    return tx.studentBlock.createMany({ data: { clientId: me, blockedClientId: other }, skipDuplicates: true });
  }

  /** Always in the same order, so two students writing to each other never wait for one another. */
  private async lockPair(tx: Prisma.TransactionClient, one: string, other: string): Promise<void> {
    const { clientAId, clientBId } = pairOf(one, other);
    await lockClientRow(tx, clientAId);
    await lockClientRow(tx, clientBId);
  }

  /** Why nothing can be sent to this person now, if so. */
  private async refusal(db: Db, me: string, other: string): Promise<{ state: WriteState; message: string } | null> {
    if (!(await this.isOpen(db))) return { state: 'closed', message: CLOSED };
    const mine = await db.messageMember.findUnique({ where: { clientId: me } });
    if (mine?.blockedAt) return { state: 'stopped', message: STOPPED };
    if (mine && !mine.accepts) return { state: 'off', message: TURNED_OFF };
    const reachable = await db.creditClient.count({
      where: {
        id: other,
        deletedAt: null,
        user: { is: { status: 'ACTIVE', deletedAt: null } },
        NOT: { messageMember: { is: { accepts: false } } },
        studentBlocks: { none: { blockedClientId: me } },
        studentBlockedBy: { none: { clientId: me } },
      },
    });
    return reachable === 1 ? null : { state: 'unavailable', message: UNAVAILABLE };
  }

  private async isOpen(db: Db): Promise<boolean> {
    return (await db.messageSettings.findUnique({ where: { id: 'default' } }))?.open ?? true;
  }

  /** My conversations, without people I blocked, requests I refused and deleted students. */
  private listed(me: string): Prisma.ConversationWhereInput {
    const other = { deletedAt: null, studentBlockedBy: { none: { clientId: me } } } satisfies Prisma.CreditClientWhereInput;
    return {
      AND: [
        {
          OR: [
            { clientAId: me, clientB: { is: other } },
            { clientBId: me, clientA: { is: other } },
          ],
        },
        { OR: [{ declinedAt: null }, { startedById: me }] },
      ],
    };
  }

  private async mine(db: Db, me: string, id: string) {
    const row = await db.conversation.findFirst({ where: { AND: [this.listed(me), { id }] } });
    if (!row) throw new NotFoundException('Conversation not found');
    return row;
  }

  private async unreadByConversation(me: string): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<{ id: string; count: number }[]>`
      SELECT c."id", COUNT(*)::int AS "count"
      FROM "Conversation" c
      JOIN "Message" m ON m."conversationId" = c."id" AND m."senderId" <> ${me}
       AND m."sentAt" > COALESCE(CASE WHEN c."clientAId" = ${me} THEN c."readAtA" ELSE c."readAtB" END, 'epoch'::timestamp)
      WHERE c."clientAId" = ${me} OR c."clientBId" = ${me}
      GROUP BY c."id"`;
    return new Map(rows.map((row) => [row.id, row.count]));
  }

  private summary(
    row: Prisma.ConversationGetPayload<{ include: { clientA: typeof PERSON; clientB: typeof PERSON } }>,
    me: string,
  ) {
    const other = row.clientAId === me ? row.clientB : row.clientA;
    return { id: row.id, name: publicName(other), imageUrl: other.user?.imageUrl || null, state: stateFor(row, me) };
  }
}
