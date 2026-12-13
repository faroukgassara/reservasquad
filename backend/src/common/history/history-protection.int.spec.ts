import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { CreditService } from 'src/component/credit/credit.service';
import { PosCatalogService } from 'src/component/pos/pos-catalog.service';
import { PosSaleOrderService } from 'src/component/pos/pos-sale-order.service';
import { ProfessorService } from 'src/component/professor/professor.service';
import { PrismaService } from 'src/prisma/prisma.service';

/**
 * Permanent deletion must not take accounting records with it. Throwaway local database only
 * (it empties tables):  TEST_DATABASE_URL=... npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

suite('permanent deletion keeps financial history', () => {
  let prisma: PrismaService;
  let credits: CreditService;
  let catalog: PosCatalogService;
  let saleOrders: PosSaleOrderService;
  let professors: ProfessorService;
  const gone = new Date();

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async () => undefined } as never;
    credits = new CreditService(prisma, audit, { get: () => ({}) } as never);
    catalog = new PosCatalogService(prisma, {} as never, audit);
    saleOrders = new PosSaleOrderService(prisma, audit, {} as never, {} as never);
    professors = new ProfessorService(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "CreditPayment","Credit","StudentPointLedger","PosStockEntry","PosProduct","CreditClient","SaleOrder","Reservation","Room","Professor" CASCADE',
    );
  });

  const client = () =>
    prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client', deletedAt: gone } });
  const product = () => prisma.posProduct.create({ data: { name: 'Café', price: 1, deletedAt: gone } });
  const debtFor = (clientId: string) =>
    prisma.credit.create({
      data: { clientId, date: gone, amount: 10, payments: { create: { date: gone, amount: 4 } }, deletedAt: gone },
    });

  it('keeps a client who has debts, even deleted ones', async () => {
    const who = await client();
    await debtFor(who.id);

    await expect(credits.hardDeleteClient(who.id)).rejects.toThrow('cannot be deleted permanently');
    expect(await prisma.credit.count()).toBe(1);
    expect(await prisma.creditPayment.count()).toBe(1);
  });

  it('keeps a client who has points history', async () => {
    const who = await client();
    await prisma.studentPointLedger.create({
      data: { clientId: who.id, delta: 5, balanceAfter: 5, reason: 'ADJUSTMENT' },
    });

    await expect(credits.hardDeleteClient(who.id)).rejects.toThrow('cannot be deleted permanently');
    expect(await prisma.studentPointLedger.count()).toBe(1);
  });

  it('still removes a client with no history', async () => {
    const who = await client();
    await credits.hardDeleteClient(who.id);
    expect(await prisma.creditClient.count()).toBe(0);
  });

  it('keeps a product that has purchase entries', async () => {
    const item = await product();
    await prisma.posStockEntry.create({ data: { productId: item.id, quantity: 5 } });

    await expect(catalog.hardDeleteProduct(item.id)).rejects.toThrow('cannot be deleted permanently');
    expect(await prisma.posStockEntry.count()).toBe(1);
  });

  it('still removes a product never bought or sold', async () => {
    const item = await product();
    await catalog.hardDeleteProduct(item.id);
    expect(await prisma.posProduct.count()).toBe(0);
  });

  it('keeps a sale order that was paid', async () => {
    const who = await client();
    const order = await prisma.saleOrder.create({
      data: { clientId: who.id, total: 10, amountPaid: 10, deletedAt: gone },
    });

    await expect(saleOrders.hardDeleteSaleOrder(order.id)).rejects.toThrow('cannot be deleted permanently');
  });

  it('keeps a professor who has bookings', async () => {
    const professor = await prisma.professor.create({ data: { firstName: 'P', lastName: 'Q', deletedAt: gone } as never });
    const room = await prisma.room.create({ data: { name: 'Salle', pricePerHour: 10, capacity: 10 } as never });
    await prisma.reservation.create({
      data: {
        roomId: room.id, professorId: professor.id, startAt: new Date('2027-01-01T10:00:00Z'),
        endAt: new Date('2027-01-01T11:00:00Z'), price: 10, title: 'Cours',
      } as never,
    });

    await expect(professors.hardDeleteProfessor(professor.id)).rejects.toThrow('cannot be deleted permanently');
    expect((await prisma.reservation.findFirstOrThrow()).professorId).toBe(professor.id);
  });

  it('the database refuses too, whatever the code does', async () => {
    const who = await client();
    await debtFor(who.id);
    const item = await product();
    await prisma.posStockEntry.create({ data: { productId: item.id, quantity: 5 } });

    await expect(prisma.creditClient.delete({ where: { id: who.id } })).rejects.toThrow();
    await expect(prisma.posProduct.delete({ where: { id: item.id } })).rejects.toThrow();
    await expect(prisma.credit.deleteMany()).rejects.toThrow();
  });
});
