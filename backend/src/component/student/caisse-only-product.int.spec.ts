import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { PosCatalogService } from '../pos/pos-catalog.service';
import { StudentPointsService } from './student-points.service';
import { StudentService } from './student.service';

/**
 * A product sold at the till only. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

type Sections = { categories: { products: { name: string }[] }[] };
const namesIn = (shop: Sections) => shop.categories.flatMap((section) => section.products.map((p) => p.name)).sort();

suite('a product sold at the till only', () => {
  let prisma: PrismaService;
  let catalog: PosCatalogService;
  let students: StudentService;
  let userId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    catalog = new PosCatalogService(prisma, {} as never, { log: async () => undefined } as never);
    students = new StudentService(
      prisma,
      new StudentPointsService(prisma),
      {} as never,
      {} as never,
      {} as never,
      { get: () => ({}) } as never,
      { closedOn: async () => ({ closed: false }) } as never,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "PosProduct","SaleOrderLine","SaleOrder","Subscription","User","CreditClient" CASCADE');
    const client = await prisma.creditClient.create({ data: { firstName: 'Ali', lastName: 'Test', pointsBalance: 1000 } });
    userId = (
      await prisma.user.create({
        data: {
          firstName: 'Ali', lastName: 'Test', email: 'ali@local.test', password: '-', status: 'ACTIVE', imageUrl: '',
          role: 'STUDENT', creditClientId: client.id,
        },
      })
    ).id;
    await catalog.createProduct({ name: 'Café', price: 2 });
  });

  const tillOnly = (name = 'Photocopie') => catalog.createProduct({ name, price: 1, visibleToClients: false });

  it('is on the till but not in the student shop, the rewards or the public menu', async () => {
    await tillOnly();

    expect((await catalog.listAvailableProducts()).map((p) => p.name)).toEqual(['Café', 'Photocopie']);
    expect(namesIn(await students.getBuvette(userId))).toEqual(['Café']);
    expect(namesIn(await students.getRewards(userId))).toEqual(['Café']);
    expect(namesIn(await catalog.getPublicMenu())).toEqual(['Café']);
  });

  it('cannot be ordered or redeemed by a student who knows its id', async () => {
    const product = await tillOnly();

    await expect(
      students.createBuvetteOrder(userId, { lines: [{ productId: product.id, quantity: 1 }] } as never),
    ).rejects.toThrow('Some products are unavailable');
    await expect(
      students.redeemReward(userId, { kind: 'buvette', productId: product.id, quantity: 1 } as never),
    ).rejects.toThrow('This product is not available');
  });

  it('is left out of the passes too', async () => {
    await catalog.createProduct({ name: 'Abonnement test', price: 5 });
    await tillOnly('Abonnement staff');

    expect((await students.listPasses()).map((p) => p.name)).toEqual(['Abonnement test']);
  });

  it('comes back when the switch is turned on again, and other edits leave the switch alone', async () => {
    const product = await tillOnly();

    await catalog.updateProduct(product.id, { price: 3 });
    expect(namesIn(await students.getBuvette(userId))).toEqual(['Café']);

    await catalog.updateProduct(product.id, { visibleToClients: true });
    expect(namesIn(await students.getBuvette(userId))).toEqual(['Café', 'Photocopie']);
  });
});
