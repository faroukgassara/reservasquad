import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosInvoiceService } from './pos-invoice.service';

/** The date of a credit note. Throwaway local database only (it empties tables). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('a credit note', () => {
  let prisma: PrismaService;
  let invoices: PosInvoiceService;

  beforeAll(async () => {
    // Only the clock is faked: the database driver needs its real timers.
    jest.useFakeTimers({
      doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'],
    });
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    await prisma.$executeRawUnsafe('TRUNCATE "InvoicePayment","Invoice","CreditClient" CASCADE');
    invoices = new PosInvoiceService(prisma, { log: async () => undefined } as never);
  });
  afterAll(async () => {
    jest.useRealTimers();
    await prisma.$disconnect();
  });

  it('gets the day and the year of Tunis, even just after midnight', async () => {
    const client = await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } });
    const invoice = await prisma.invoice.create({
      data: { clientId: client.id, status: 'POSTED', invoiceDate: new Date('2026-12-20'), total: 50, year: 2026, sequence: 1 },
    });

    jest.setSystemTime(new Date('2026-12-31T23:30:00Z')); // 00:30 on 1 January in Tunis
    const note = await invoices.createCreditNote(invoice.id);

    expect(note.invoiceDate).toEqual(new Date('2027-01-01'));
    expect((await invoices.post(note.id)).year).toBe(2027);
  });
});
