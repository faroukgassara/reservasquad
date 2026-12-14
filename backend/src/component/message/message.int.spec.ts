import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'src/prisma/prisma.service';
import { PushService } from '../push/push.service';
import { StoryService } from '../story/story.service';
import { MessageAdminService } from './message-admin.service';
import { MessageService } from './message.service';

/**
 * Private messages against a real database. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

type Person = { user: string; client: string; story: string };

suite('private messages', () => {
  let prisma: PrismaService;
  let stories: StoryService;
  let messages: MessageService;
  let admin: MessageAdminService;
  const told: object[] = [];
  const logged: { action: string; userId?: string | null }[] = [];
  let mia: Person;
  let sami: Person;
  let rania: Person;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const push = new PushService(prisma, { get: () => ({}) } as never, { emitToUser: () => undefined } as never);
    stories = new StoryService(prisma, {} as never, {} as never, push);
    messages = new MessageService(prisma, stories, push, { notifyAdmins: async (n: object) => void told.push(n) } as never);
    admin = new MessageAdminService(prisma, { log: async (entry: never) => void logged.push(entry) } as never);
  });

  afterAll(() => prisma.$disconnect());

  const addStory = async (client: string) =>
    (await prisma.story.create({ data: { authorClientId: client, fileName: `${randomUUID()}.jpg`, expiresAt: new Date(Date.now() + 3_600_000) } })).id;
  const student = async (firstName: string, lastName: string): Promise<Person> => {
    const client = await prisma.creditClient.create({ data: { firstName, lastName } });
    const user = await prisma.user.create({
      data: { firstName, lastName, email: `${randomUUID()}@message.test`, password: 'x', imageUrl: '', role: 'STUDENT', status: 'ACTIVE', creditClientId: client.id },
    });
    return { user: user.id, client: client.id, story: await addStory(client.id) };
  };

  beforeEach(async () => {
    told.length = logged.length = 0;
    await prisma.$executeRawUnsafe(
      'TRUNCATE "Story","StoryMember","StorySettings","Conversation","Message","MessageReport","StudentBlock","MessageMember","MessageSettings","Notification" CASCADE',
    );
    mia = await student('Mia', 'Mansour');
    sami = await student('Sami', 'Khelifi');
    rania = await student('Rania', 'Rezgui');
  });

  const write = async (from: Person, to: Person, text = 'Salut !') => (await messages.reply(from.user, to.story, text)).conversationId;
  const inbox = async (who: Person) => (await messages.overview(who.user)).conversations;
  const texts = async (who: Person, id: string) => (await messages.thread(who.user, id)).messages.map((message) => message.text);
  /** Both agreed to write to each other. */
  const friends = async () => {
    const id = await write(sami, mia);
    await messages.accept(mia.user, id);
    return id;
  };
  const alerts = (who: Person) => prisma.notification.findMany({ where: { userId: who.user, readAt: null } });
  const waitForAlerts = async (who: Person, count: number) => {
    for (let i = 0; i < 40 && (await alerts(who)).length !== count; i += 1) await new Promise((r) => setTimeout(r, 25));
    return alerts(who);
  };

  it('starts with a request: one message, until the other accepts', async () => {
    const id = await write(sami, mia, '  Tu révises\n\n\n\noù ?  ');

    expect(await inbox(mia)).toEqual([expect.objectContaining({ id, name: 'Sami K.', state: 'request', unread: 1, lastText: 'Tu révises\n\noù ?' })]);
    expect(await inbox(sami)).toEqual([expect.objectContaining({ id, name: 'Mia M.', state: 'waiting', unread: 0 })]);
    await expect(messages.send(sami.user, id, 'Allô ?')).rejects.toThrow('Wait for their answer');
    await expect(write(sami, mia)).rejects.toThrow('Wait for their answer');

    await messages.accept(mia.user, id);
    await messages.send(sami.user, id, 'Merci');
    await messages.send(mia.user, id, 'Au calme');
    expect(await texts(sami, id)).toEqual(['Tu révises\n\noù ?', 'Merci', 'Au calme']);
    expect((await inbox(mia))[0].state).toBe('open');
    expect(JSON.stringify(await messages.overview(sami.user))).not.toContain('Mansour');
  });

  it('accepts by answering, and cannot accept one’s own request', async () => {
    const id = await write(sami, mia);
    await expect(messages.accept(sami.user, id)).rejects.toThrow('Conversation not found');
    await messages.send(mia.user, id, 'Oui');
    expect((await inbox(sami))[0].state).toBe('open');
  });

  it('joins both when they write to each other at the same moment', async () => {
    const [a, b] = await Promise.all([write(sami, mia, 'A'), write(mia, sami, 'B')]);
    expect(a).toBe(b);
    expect((await texts(mia, a)).sort()).toEqual(['A', 'B']);
    expect((await inbox(mia))[0].state).toBe('open');
  });

  it('takes a refused request away without telling the sender', async () => {
    const id = await write(sami, mia);
    await messages.decline(mia.user, id);
    expect(await inbox(mia)).toEqual([]);
    expect((await messages.unread(mia.user)).count).toBe(0);
    expect((await inbox(sami))[0].state).toBe('waiting');
    await expect(messages.send(sami.user, id, 'Allô ?')).rejects.toThrow('Wait for their answer');
    // Writing to them later is a change of mind.
    expect(await write(mia, sami)).toBe(id);
    expect((await inbox(mia))[0].state).toBe('open');
  });

  it('is closed to everyone else', async () => {
    const id = await friends();
    await expect(messages.thread(rania.user, id)).rejects.toThrow('Conversation not found');
    await expect(messages.send(rania.user, id, 'Coucou')).rejects.toThrow('Conversation not found');
    await expect(messages.block(rania.user, id)).rejects.toThrow('Conversation not found');
    const { messages: [first] } = await messages.thread(mia.user, id);
    await expect(messages.report(rania.user, id, first.id, 'RUDE')).rejects.toThrow('Conversation not found');
  });

  it('needs a story the student can open, and not their own or one of the centre', async () => {
    await expect(write(sami, sami)).rejects.toThrow('Story not found');
    const centre = await prisma.story.create({ data: { fileName: 'x.jpg', expiresAt: new Date(Date.now() + 1000) } });
    await expect(messages.reply(sami.user, centre.id, 'Bonjour')).rejects.toThrow('Story not found');
    await prisma.story.update({ where: { id: mia.story }, data: { expiresAt: new Date(0) } });
    await expect(write(sami, mia)).rejects.toThrow('Story not found');
  });

  it('counts what is new, until it is read up to a message', async () => {
    const id = await friends();
    await messages.read(mia.user, id, (await messages.thread(mia.user, id)).messages[0].id);
    const second = await messages.send(sami.user, id, 'Deux');
    await messages.send(sami.user, id, 'Trois');
    expect((await inbox(mia))[0].unread).toBe(2);
    expect((await messages.unread(mia.user)).count).toBe(1);
    await messages.read(mia.user, id, second.id);
    expect((await inbox(mia))[0].unread).toBe(1);
  });

  it('says who wrote, never what, in one notification that goes when it is read', async () => {
    const id = await friends();
    await waitForAlerts(mia, 1);
    await messages.send(sami.user, id, 'Un secret');
    await messages.send(sami.user, id, 'Encore un secret');
    await new Promise((r) => setTimeout(r, 150));
    const [alert, ...more] = await alerts(mia);
    expect(more).toEqual([]);
    expect(alert).toMatchObject({ title: 'Sami K. vous a écrit', data: { url: `/espace/messages/${id}` } });
    expect(JSON.stringify(alert)).not.toContain('secret');

    const { messages: all } = await messages.thread(mia.user, id);
    await messages.read(mia.user, id, all[all.length - 1].id);
    expect(await alerts(mia)).toEqual([]);
  });

  it('cuts messages and stories both ways when someone is blocked, and can be undone', async () => {
    const id = await friends();
    await messages.block(mia.user, id);

    expect(await inbox(mia)).toEqual([]);
    await expect(messages.send(sami.user, id, 'Allô ?')).rejects.toThrow('does not receive messages');
    const feedOf = async (who: Person) => (await stories.feed(who.user)).groups.map((group) => group.name);
    expect(await feedOf(sami)).toEqual(expect.not.arrayContaining(['Mia M.']));
    expect(await feedOf(mia)).toEqual(expect.not.arrayContaining(['Sami K.']));
    expect(await feedOf(rania)).toEqual(expect.arrayContaining(['Mia M.', 'Sami K.']));
    await expect(write(sami, mia)).rejects.toThrow('Story not found');

    const { blocked } = await messages.overview(mia.user);
    expect(blocked).toEqual([{ id: expect.any(String), name: 'Sami K.' }]);
    await expect(messages.unblock(sami.user, blocked[0].id)).resolves.toBeUndefined();
    expect((await messages.overview(mia.user)).blocked).toHaveLength(1);
    await messages.unblock(mia.user, blocked[0].id);
    await messages.send(sami.user, id, 'De retour');
    expect(await inbox(mia)).toHaveLength(1);
  });

  it('lets a student receive nothing from anybody', async () => {
    const id = await friends();
    await messages.setAccepts(mia.user, false);
    await expect(messages.send(sami.user, id, 'Allô ?')).rejects.toThrow('does not receive messages');
    await expect(write(rania, mia)).rejects.toThrow('does not receive messages');
    await expect(messages.send(mia.user, id, 'Oui ?')).rejects.toThrow('Turn your messages on');
    expect(await messages.check(rania.user, mia.story)).toMatchObject({ state: 'unavailable', name: 'Mia M.' });
    await messages.setAccepts(mia.user, true);
    expect(await messages.check(rania.user, mia.story)).toMatchObject({ state: 'ready' });
  });

  it('stops at five new people a day, even when they are written to together', async () => {
    const others = await Promise.all(Array.from({ length: 7 }, (_, i) => student(`Ami${i}`, 'X')));
    const sent = await Promise.allSettled(others.map((other) => write(sami, other)));
    expect(sent.filter((result) => result.status === 'fulfilled')).toHaveLength(5);
  });

  it('lets staff close messages, or stop one student', async () => {
    const id = await friends();
    await admin.setBlocked(sami.client, true);
    await expect(messages.send(sami.user, id, 'Allô ?')).rejects.toThrow('You can no longer write');
    await messages.send(mia.user, id, 'Tu es là ?');
    await admin.setBlocked(sami.client, false);
    await admin.updateSettings({ open: false });
    await expect(messages.send(sami.user, id, 'Allô ?')).rejects.toThrow('Messages are closed');
    expect((await messages.overview(sami.user)).open).toBe(false);
  });

  it('shows staff the reported message and the ten before it only, writes it down, and nothing once closed', async () => {
    const id = await friends();
    for (let i = 1; i <= 12; i += 1) await messages.send(sami.user, id, `m${i}`);
    await messages.send(sami.user, id, 'insulte');
    await messages.send(sami.user, id, 'après');
    const bad = (await messages.thread(mia.user, id)).messages.find((message) => message.text === 'insulte');
    const own = await messages.send(mia.user, id, 'stop');
    await expect(messages.report(mia.user, id, own.id, 'RUDE')).rejects.toThrow('Message not found');

    await messages.report(mia.user, id, bad?.id ?? '', 'RUDE');

    expect(told).toEqual([expect.objectContaining({ type: 'STUDENT_STORY_REPORTED', data: expect.objectContaining({ message: true }) })]);
    expect(await inbox(mia)).toEqual([]);
    const [report] = await admin.reports();
    expect(report).toMatchObject({ reason: 'RUDE', sender: 'Sami Khelifi', reporter: 'Mia Mansour', senderClientId: sami.client });
    expect(JSON.stringify(report)).not.toContain('insulte');

    const opened = await admin.openReport(report.id, 'staff');
    expect(opened.messages).toHaveLength(11);
    expect(opened.messages[10]).toMatchObject({ text: 'insulte', reported: true, fromSender: true });
    expect(JSON.stringify(opened)).not.toContain('après');
    expect(logged).toEqual([expect.objectContaining({ action: 'READ', userId: 'staff' })]);

    await admin.closeReport(report.id, 'staff');
    expect((await admin.summary()).reported).toBe(0);
    await expect(admin.openReport(report.id, 'staff')).rejects.toThrow('Report not found');
  });

  it('deletes messages after 90 days, except in a conversation with an open report', async () => {
    const old = new Date(Date.now() - 91 * 24 * 3_600_000);
    const id = await friends();
    const other = await write(rania, mia);
    await messages.report(mia.user, other, (await messages.thread(mia.user, other)).messages[0].id, 'OTHER');
    await prisma.message.updateMany({ data: { sentAt: old } });
    await prisma.conversation.updateMany({ data: { lastMessageAt: old } });
    await messages.send(mia.user, id, 'récent');

    await admin.purge();

    expect(await texts(mia, id)).toEqual(['récent']);
    expect(await prisma.message.count({ where: { conversationId: other } })).toBe(1);
    await admin.closeReport((await admin.reports())[0].id, 'staff');
    await admin.purge();
    expect(await prisma.conversation.findUnique({ where: { id: other } })).toBeNull();
  });

  it('gives long conversations in pages', async () => {
    const id = await friends();
    await prisma.message.createMany({
      data: Array.from({ length: 60 }, (_, i) => ({ conversationId: id, senderId: sami.client, text: `n${i}`, sentAt: new Date(Date.now() + i) })),
    });
    const last = await messages.thread(mia.user, id);
    expect(last).toMatchObject({ hasMore: true });
    expect(last.messages).toHaveLength(50);
    const before = await messages.thread(mia.user, id, last.messages[0].id);
    expect(before.messages).toHaveLength(11);
    expect(before.hasMore).toBe(false);
  });
});
