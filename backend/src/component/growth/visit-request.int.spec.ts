import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { resetRateLimits } from 'src/common/guards/rate-limit.guard';
import { PrismaService } from 'src/prisma/prisma.service';
import { VisitRequestService } from './visit-request.service';

/** Requests from the public page. Throwaway local database only (it empties tables). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const NOW = new Date('2026-12-22T10:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const CONFIG = { get: () => ({ SMTP_SEND: 'no-reply@x.tn', FRONT_URL: 'https://app.example.com' }) } as never;

suite('visit requests', () => {
  let prisma: PrismaService;
  let service: VisitRequestService;
  let staff: string;
  let mails: { to: string[]; subject: string; template: string }[];

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    resetRateLimits();
    await prisma.$executeRawUnsafe('TRUNCATE "VisitRequest","Subscription","PosOrder","PosSession","CreditClient" CASCADE');
    await prisma.user.deleteMany({ where: { email: { endsWith: '@visit.test' } } });
    staff = (
      await prisma.user.create({
        data: { firstName: 'Leila', lastName: 'Test', email: 'staff@visit.test', password: 'x', imageUrl: '', role: 'ADMIN', status: 'ACTIVE' },
      })
    ).id;
    mails = [];
    const email = { sendMail: async (mail: never) => void mails.push(mail), getBiblioSquadLogoAttachment: () => ({ filename: 'logo.png' }) };
    service = new VisitRequestService(prisma, email as never, new FileUploadService(), CONFIG);
  });

  const ask = (more: object = {}, now = NOW) =>
    service.create({ kind: 'VISIT', name: 'Sarra', phone: '20 123 456', locale: 'fr', ...more } as never, now);
  const first = async (now = NOW) => (await service.list(now)).requests[0];

  it('keeps who, when and where they come from', async () => {
    await ask({ wantedOn: '2026-12-23', moment: 'EVENING', profile: 'students', source: 'Instagram', message: ' Je viens avec une amie ' });
    expect(await first()).toMatchObject({
      name: 'Sarra',
      phone: '+21620123456',
      whatsapp: '21620123456',
      status: 'NEW',
      wantedOn: '2026-12-23',
      moment: 'EVENING',
      profile: 'students',
      source: 'instagram',
      message: 'Je viens avec une amie',
      client: null,
      bought: null,
    });
  });

  it('refuses a number nobody can call, and a day in the past', async () => {
    await expect(ask({ phone: '12' })).rejects.toThrow('Invalid phone');
    await expect(ask({ wantedOn: '2026-12-21' })).rejects.toThrow('Invalid date');
    expect((await service.list(NOW)).requests).toHaveLength(0);
  });

  it('updates the request of someone who sends it twice', async () => {
    await ask({ message: 'Bonjour' });
    await ask({ phone: '+216 20 123 456', wantedOn: '2026-12-24' }, later(5));
    const { requests } = await service.list(later(6));
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ wantedOn: '2026-12-24', message: 'Bonjour' });
  });

  it('keeps apart a visit and a room asked with the same number', async () => {
    await ask({ wantedOn: '2026-12-24', moment: 'EVENING', message: 'Je passe voir' });
    await ask({ kind: 'ROOM', people: 15 }, later(180));
    const { requests } = await service.list(later(181));
    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({ kind: 'VISIT', wantedOn: '2026-12-24', message: 'Je passe voir' });
    expect(requests[1]).toMatchObject({ kind: 'ROOM', people: 15, wantedOn: null, moment: null, message: null });
  });

  it('answers a robot like a person, and keeps nothing', async () => {
    await ask({ website: 'http://spam.example' });
    expect((await service.list(NOW)).requests).toHaveLength(0);
    expect(mails).toHaveLength(0);
  });

  it('stops a flood of requests with different numbers', async () => {
    for (let i = 0; i < 60; i += 1) await ask({ phone: `20 1234${String(i).padStart(2, '0')}` });
    await expect(ask({ phone: '21 000 000' })).rejects.toThrow('Too many');
  });

  it('writes only a few mails an hour, whatever the number of requests', async () => {
    for (let i = 0; i < 12; i += 1) await ask({ phone: `20 1234${10 + i}` });
    for (let sent = -1; sent !== mails.length; ) {
      sent = mails.length;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    expect(mails).toHaveLength(5);
    expect(await service.waiting()).toMatchObject({ waiting: 12 });
  });

  it('writes to the admins without letting a visitor put code in the mail', async () => {
    await ask({ name: '<img src=x>', message: '<script>alert(1)</script>' });
    for (let i = 0; i < 100 && !mails.length; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toEqual(['staff@visit.test']);
    expect(mails[0].template).toContain('href="https://app.example.com/fr/settings/visits"');
    expect(mails[0].template).toContain('&lt;script&gt;');
    expect(mails[0].template).not.toContain('<script>');
    expect(mails[0].template).not.toContain('<img src=x>');
  });

  it('counts those that wait for an answer, the oldest first in the list', async () => {
    await ask({ name: 'Ancienne' });
    await ask({ name: 'Nouvelle', phone: '21 000 000' }, later(30));
    expect(await service.waiting()).toEqual({ ready: true, waiting: 2, newest: later(30).toISOString() });
    expect((await service.list(later(60))).requests.map((one) => one.name)).toEqual(['Ancienne', 'Nouvelle']);
  });

  it('follows a request: contacted, came, and back', async () => {
    await ask();
    const { id } = await first();
    await service.setStatus(id, { status: 'CONTACTED' }, staff, later(10));
    expect(await first()).toMatchObject({ status: 'CONTACTED', contactedAt: later(10).toISOString(), handledBy: 'Leila Test' });
    // Answered or opened again, it is not a new request: nobody has to be told twice.
    expect(await service.waiting()).toEqual({ ready: true, waiting: 0, newest: NOW.toISOString() });
    await service.setStatus(id, { status: 'CAME' }, staff, later(20));
    expect(await first()).toMatchObject({ status: 'CAME', cameAt: later(20).toISOString() });
    await service.setStatus(id, { status: 'NEW' }, staff, later(30));
    expect(await first()).toMatchObject({ status: 'NEW', contactedAt: null, cameAt: null });
    await expect(service.setStatus('unknown', { status: 'CAME' }, staff)).rejects.toThrow('not found');
  });

  it('recognises a customer by the phone, and counts what they bought since', async () => {
    const { id: clientId } = await prisma.creditClient.create({ data: { firstName: 'Sarra', lastName: 'Ben Ali', phone: '20.123.456' } });
    const session = (await prisma.posSession.create({ data: { openingCash: 0 } })).id;
    const sale = (at: Date, total: number) =>
      prisma.posOrder.create({
        data: { sessionId: session, creditClientId: clientId, total, amountPaid: total, createdAt: at, lines: { create: [{ productName: 'Pass', quantity: 1, unitPrice: total, total }] } },
      });
    await sale(later(-60), 8); // before the request: not its result
    await ask({ source: 'google' });
    expect(await first()).toMatchObject({ client: { id: clientId, name: 'Sarra Ben Ali' }, bought: null });
    await sale(later(60), 28);
    expect(await first(later(90))).toMatchObject({ bought: { amount: 28, count: 1 } });
    await service.setStatus((await first()).id, { status: 'CAME' }, staff, later(95));
    expect(await prisma.visitRequest.findFirst()).toMatchObject({ status: 'CAME', clientId });
  });

  it('does not lead to a deleted customer file, but to the one that replaces it', async () => {
    const file = () => prisma.creditClient.create({ data: { firstName: 'Sarra', lastName: 'Ben Ali', phone: '20123456' } });
    const old = await file();
    await ask();
    await service.setStatus((await first()).id, { status: 'CAME' }, staff, later(5));
    expect(await first(later(6))).toMatchObject({ client: { id: old.id } });
    await prisma.creditClient.update({ where: { id: old.id }, data: { deletedAt: later(10) } });
    expect(await first(later(20))).toMatchObject({ status: 'CAME', client: null, bought: null });
    const next = await file();
    expect(await first(later(30))).toMatchObject({ client: { id: next.id } });
  });

  it('forgets closed requests after six months, never an open one', async () => {
    await ask({ name: 'Ouverte' }, later(-60 * 24 * 200));
    await ask({ name: 'Perdue', phone: '21 000 000' }, later(-60 * 24 * 200));
    const lost = (await service.list(NOW)).requests.find((one) => one.name === 'Perdue')!;
    await service.setStatus(lost.id, { status: 'LOST' }, staff);
    expect((await service.list(NOW)).requests.map((one) => one.name)).toEqual(['Ouverte']);
  });
});

suite('before the table exists', () => {
  it('says so instead of failing', async () => {
    // A connection that does not look in the schema of the tables: for the service, they are not there.
    const elsewhere = `${url}${url!.includes('?') ? '&' : '?'}options=-c%20search_path%3Dpg_catalog`;
    const prisma = new PrismaService({ get: () => elsewhere } as never);
    await prisma.$connect();
    try {
      const service = new VisitRequestService(prisma, {} as never, {} as never, CONFIG);
      expect(await service.ready()).toBe(false);
      expect(await service.waiting()).toEqual({ ready: false, waiting: 0, newest: null });
      expect(await service.list(NOW)).toMatchObject({ ready: false, requests: [] });
      await expect(service.create({ kind: 'VISIT', name: 'Sarra', phone: '20 123 456', locale: 'fr' } as never)).rejects.toThrow('not ready');
    } finally {
      await prisma.$disconnect();
    }
  });
});
