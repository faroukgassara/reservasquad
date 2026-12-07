import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from 'src/prisma/prisma.service';
import { StudentPointsService } from '../student/student-points.service';
import { PosOrderService } from './pos-order.service';

/**
 * A repeated "validate" (lost answer, double press) must not record a second sale.
 * Runs against a throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest sale-idempotency
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;

suite('the same till request twice', () => {
  let prisma: PrismaService;
  let orders: PosOrderService;
  let productId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    orders = new PosOrderService(
      prisma,
      { log: async () => undefined } as never,
      new StudentPointsService(prisma),
      { recordFromActivatedSubscription: async () => undefined } as never,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "PosRequest","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","StudentPointLedger","PosProduct","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    productId = (await prisma.posProduct.create({ data: { name: 'Café', price: 5, stockQty: 10, type: 'STOCKABLE' } }))
      .id;
  });

  const cart = (requestId: string | undefined, quantity = 1) =>
    ({
      requestId,
      lines: [{ productId, quantity, unitPrice: 5 }],
      payments: [{ method: 'CASH', amount: 5 * quantity }],
    }) as never;

  const sales = () => prisma.posOrder.count();
  const stock = async () =>
    Number((await prisma.posProduct.findUniqueOrThrow({ where: { id: productId } })).stockQty);

  it('pressing validate again after a lost answer returns the same sale', async () => {
    const id = randomUUID();
    const first = (await orders.create(cart(id))) as { id: string };
    const second = (await orders.create(cart(id))) as { id: string };

    expect(second.id).toBe(first.id);
    expect(await sales()).toBe(1);
    expect(await stock()).toBe(9);
  });

  it('two identical requests arriving together record one sale', async () => {
    const id = randomUUID();
    const [a, b] = (await Promise.all([orders.create(cart(id)), orders.create(cart(id))])) as { id: string }[];

    expect(a.id).toBe(b.id);
    expect(await sales()).toBe(1);
    expect(await stock()).toBe(9);
  });

  it('refuses the same number with a changed cart instead of silently dropping the change', async () => {
    const id = randomUUID();
    await orders.create(cart(id, 1));

    const retry = orders.create(cart(id, 2));
    await expect(retry).rejects.toBeInstanceOf(ConflictException);
    await expect(orders.create(cart(id, 2))).rejects.toMatchObject({
      response: { code: 'SALE_ALREADY_RECORDED', orderNumber: expect.any(Number) },
    });
    expect(await sales()).toBe(1);
  });

  it('a refused sale leaves the number free, so the corrected cart goes through', async () => {
    const id = randomUUID();
    const underpaid = { requestId: id, lines: [{ productId, quantity: 1, unitPrice: 5 }], payments: [{ method: 'CASH', amount: 1 }] };
    await expect(orders.create(underpaid as never)).rejects.toThrow('Payments do not cover');

    await orders.create(cart(id));
    expect(await sales()).toBe(1);
  });

  it('a sale on the client account is charged once', async () => {
    const client = await prisma.creditClient.create({ data: { firstName: 'Test', lastName: 'Client' } });
    const onCredit = {
      requestId: randomUUID(),
      creditClientId: client.id,
      lines: [{ productId, quantity: 1, unitPrice: 5 }],
      payments: [{ method: 'CLIENT_ACCOUNT', amount: 5 }],
    } as never;

    const first = await orders.create(onCredit);
    const second = await orders.create(onCredit);

    expect(second).toEqual(first);
    expect(await prisma.credit.count()).toBe(1);
    expect(await stock()).toBe(9);
  });

  it('two different carts are two sales, and requests without a number behave as before', async () => {
    await orders.create(cart(randomUUID()));
    await orders.create(cart(randomUUID()));
    await orders.create(cart(undefined));
    await orders.create(cart(undefined));

    expect(await sales()).toBe(4);
  });
});
