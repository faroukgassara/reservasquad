import * as bcrypt from 'bcrypt';
import {
  EDiscountType,
  EStatus,
  EStudentPointReason,
  ESubscriptionStatus,
  ESubscriptionUnit,
  PrismaClient,
} from 'src/generated/prisma/client';
import { ESPACE_ENTER_NOTE } from 'src/component/pos/pos.utils';

/** Shared password for every local mock student account. */
export const ESPACE_MOCK_PASSWORD = 'Student123!';

const MOCK_REF = 'MockEspace';
const MOCK_SUB_MARKER = 'MOCK_ESPACE_SEED';

type PassKind = 'none' | 'active' | 'expired' | 'today-enter' | 'draft-enter';

interface MockStudent {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  cin: string;
  /** Final pointsBalance after seed. */
  points: number;
  /** POS_PURCHASE points earned this month (leaderboard). */
  monthlyPurchases: number;
  pass: PassKind;
  /** Extra ESPACE_ENTER check-ins earlier this month (study-time ranking). */
  studyCheckIns?: number;
  /**
   * Journalier présence days to seed (lifetime stamp / streak / monthly).
   * Consecutive calendar days ending today — weekends included.
   */
  presenceDays?: number;
  note: string;
}

/**
 * Local-only personas for student espace QA.
 * Login at /espace/login — password for all: Student123!
 */
export const ESPACE_MOCK_STUDENTS: MockStudent[] = [
  {
    email: 'student.top@local.test',
    firstName: 'Top',
    lastName: 'Scorer',
    phone: '90000001',
    cin: 'MOCK00001',
    points: 420,
    monthlyPurchases: 180,
    pass: 'active',
    studyCheckIns: 2,
    presenceDays: 12,
    note: 'High points + monthly purchases — should lead classement (points)',
  },
  {
    email: 'student.rich@local.test',
    firstName: 'Rania',
    lastName: 'Rich',
    phone: '90000002',
    cin: 'MOCK00002',
    points: 850,
    monthlyPurchases: 95,
    pass: 'active',
    presenceDays: 6,
    note: 'Lots of points to redeem rewards; active membership',
  },
  {
    email: 'student.mid@local.test',
    firstName: 'Mehdi',
    lastName: 'Mid',
    phone: '90000003',
    cin: 'MOCK00003',
    points: 75,
    monthlyPurchases: 40,
    pass: 'active',
    studyCheckIns: 1,
    presenceDays: 4,
    note: 'Mid-pack ranking / can redeem cheap rewards only',
  },
  {
    email: 'student.broke@local.test',
    firstName: 'Bilel',
    lastName: 'Broke',
    phone: '90000004',
    cin: 'MOCK00004',
    points: 3,
    monthlyPurchases: 3,
    pass: 'today-enter',
    presenceDays: 1,
    note: 'Almost no points; 7-day pass starting today (attendance grows day by day)',
  },
  {
    email: 'student.nopass@local.test',
    firstName: 'Nour',
    lastName: 'NoPass',
    phone: '90000005',
    cin: 'MOCK00005',
    points: 160,
    monthlyPurchases: 55,
    pass: 'none',
    note: 'Points but no subscription — enter / redeem pass flows',
  },
  {
    email: 'student.expired@local.test',
    firstName: 'Emna',
    lastName: 'Expired',
    phone: '90000006',
    cin: 'MOCK00006',
    points: 55,
    monthlyPurchases: 12,
    pass: 'expired',
    presenceDays: 2,
    note: 'Expired membership — renew / enter path',
  },
  {
    email: 'student.hours@local.test',
    firstName: 'Hedi',
    lastName: 'Hours',
    phone: '90000007',
    cin: 'MOCK00007',
    points: 30,
    monthlyPurchases: 8,
    pass: 'active',
    studyCheckIns: 6,
    presenceDays: 8,
    note: 'Many check-ins this month — should lead study-time classement',
  },
  {
    email: 'student.redeemer@local.test',
    firstName: 'Rym',
    lastName: 'Redeemer',
    phone: '90000008',
    cin: 'MOCK00008',
    points: 45,
    monthlyPurchases: 120,
    pass: 'active',
    presenceDays: 5,
    note: 'Spent points already (history has redemptions); still mid balance',
  },
  {
    email: 'student.empty@local.test',
    firstName: 'Eya',
    lastName: 'Empty',
    phone: '90000009',
    cin: 'MOCK00009',
    points: 0,
    monthlyPurchases: 0,
    pass: 'none',
    note: 'Brand-new student — empty home / no QR / no ranking',
  },
  {
    email: 'student.draft@local.test',
    firstName: 'Dali',
    lastName: 'Draft',
    phone: '90000010',
    cin: 'MOCK00010',
    points: 20,
    monthlyPurchases: 5,
    pass: 'draft-enter',
    note: 'Unpaid DRAFT enter pass waiting for caisse activation',
  },
];

function startOfMonth(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0);
  return d;
}

function dateOnly(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

async function resolvePassProduct(prisma: PrismaClient) {
  const product =
    (await prisma.posProduct.findFirst({
      where: {
        deletedAt: null,
        subscriptionDuration: { not: null },
        name: { contains: 'Journée Complet', mode: 'insensitive' },
      },
      orderBy: { createdAt: 'asc' },
    })) ??
    (await prisma.posProduct.findFirst({
      where: { deletedAt: null, subscriptionDuration: { not: null } },
      orderBy: { createdAt: 'asc' },
    }));

  return {
    productId: product?.id ?? null,
    productName: product?.name ?? 'Abonnement Journée Complet',
    duration: product?.subscriptionDuration ?? 1,
    unit: (product?.subscriptionUnit as ESubscriptionUnit | null) ?? ESubscriptionUnit.DAY,
    unitPrice: Number(product?.price ?? 10),
  };
}

async function resolveHalfDayProduct(prisma: PrismaClient) {
  const product = await prisma.posProduct.findFirst({
    where: {
      deletedAt: null,
      subscriptionDuration: { not: null },
      name: { contains: 'Demi', mode: 'insensitive' },
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!product) return null;
  return {
    productId: product.id,
    productName: product.name,
    duration: product.subscriptionDuration ?? 1,
    unit: (product.subscriptionUnit as ESubscriptionUnit | null) ?? ESubscriptionUnit.DAY,
    unitPrice: Number(product.price),
  };
}

async function resolveBuvetteProduct(prisma: PrismaClient) {
  const product = await prisma.posProduct.findFirst({
    where: {
      deletedAt: null,
      subscriptionDuration: null,
      OR: [
        { category: { name: { equals: 'Buvette', mode: 'insensitive' } } },
        { name: { contains: 'café', mode: 'insensitive' } },
        { name: { contains: 'cafe', mode: 'insensitive' } },
        { name: { contains: 'eau', mode: 'insensitive' } },
      ],
    },
    orderBy: { createdAt: 'asc' },
  });
  return product;
}

async function seedPresenceRewardDefaults(prisma: PrismaClient) {
  const pass = await resolvePassProduct(prisma);
  const buvette = await resolveBuvetteProduct(prisma);
  if (!pass.productId || !buvette?.id) {
    console.log('  ⚠ skip presence reward defaults (missing pass/buvette product)');
    return;
  }

  const stampTiers = [
    {
      key: 'stamp-5',
      threshold: 5,
      rewardKind: 'buvette',
      productId: buvette.id,
      label: 'Café offert (5j)',
    },
    {
      key: 'stamp-10',
      threshold: 10,
      rewardKind: 'pass',
      productId: pass.productId,
      label: 'Journée offerte (10j)',
    },
  ];
  const monthlyTiers = [
    {
      key: 'month-8',
      threshold: 8,
      rewardKind: 'buvette',
      productId: buvette.id,
      label: 'Snack du mois (8j)',
    },
    {
      key: 'month-15',
      threshold: 15,
      rewardKind: 'pass',
      productId: pass.productId,
      label: 'Journée du mois (15j)',
    },
  ];
  const streakTiers = [
    {
      key: 'streak-3',
      threshold: 3,
      rewardKind: 'buvette',
      productId: buvette.id,
      label: 'Série 3 jours',
    },
    {
      key: 'streak-7',
      threshold: 7,
      rewardKind: 'pass',
      productId: pass.productId,
      label: 'Série 7 jours',
    },
  ];

  await prisma.presenceRewardSettings.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      enabled: true,
      stampTiers,
      monthlyTiers,
      streakTiers,
    },
    update: {
      enabled: true,
      stampTiers,
      monthlyTiers,
      streakTiers,
    },
  });
  console.log('  ✓ présence reward tiers (stamp / monthly / streak)');
}

export const seedEspaceStudents = async (prisma: PrismaClient) => {
  console.log('--- Seeding local espace mock students ---');

  // Ensure monthly ranking includes seeded ledger rows.
  const monthStart = startOfMonth();
  await prisma.posSettings.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      studentProgramStartedAt: monthStart,
    },
    update: {
      studentProgramStartedAt: monthStart,
    },
  });

  await seedPresenceRewardDefaults(prisma);

  const passwordHash = await bcrypt.hash(ESPACE_MOCK_PASSWORD, 12);
  const fullDay = await resolvePassProduct(prisma);
  const halfDay = (await resolveHalfDayProduct(prisma)) ?? fullDay;
  const emails = ESPACE_MOCK_STUDENTS.map((s) => s.email);

  for (const mock of ESPACE_MOCK_STUDENTS) {
    let client = await prisma.creditClient.findFirst({
      where: { email: { equals: mock.email, mode: 'insensitive' }, deletedAt: null },
    });

    if (!client) {
      client = await prisma.creditClient.create({
        data: {
          firstName: mock.firstName,
          lastName: mock.lastName,
          email: mock.email,
          phone: mock.phone,
          cin: mock.cin,
          pointsBalance: 0,
        },
      });
    } else {
      client = await prisma.creditClient.update({
        where: { id: client.id },
        data: {
          firstName: mock.firstName,
          lastName: mock.lastName,
          phone: mock.phone,
          cin: mock.cin,
          pointsBalance: 0,
        },
      });
    }

    await prisma.user.upsert({
      where: { email: mock.email },
      update: {
        firstName: mock.firstName,
        lastName: mock.lastName,
        phone: mock.phone,
        password: passwordHash,
        status: EStatus.ACTIVE,
        role: 'STUDENT',
        creditClientId: client.id,
        imageUrl: '',
      },
      create: {
        firstName: mock.firstName,
        lastName: mock.lastName,
        email: mock.email,
        phone: mock.phone,
        password: passwordHash,
        status: EStatus.ACTIVE,
        role: 'STUDENT',
        creditClientId: client.id,
        imageUrl: '',
      },
    });

    // Wipe previous mock ledger / mock subscriptions / présence for a clean re-seed.
    await prisma.studentPointLedger.deleteMany({
      where: { clientId: client.id, refType: MOCK_REF },
    });
    await prisma.subscription.deleteMany({
      where: {
        clientId: client.id,
        OR: [{ note: { contains: MOCK_SUB_MARKER } }, { note: { startsWith: `${ESPACE_ENTER_NOTE}|${MOCK_SUB_MARKER}` } }],
      },
    });
    await prisma.studentPresenceClaim.deleteMany({ where: { clientId: client.id } });
    await prisma.studentPresenceDay.deleteMany({ where: { clientId: client.id } });

    const ledgerRows: {
      delta: number;
      reason: EStudentPointReason;
      refId: string;
      note: string;
      createdAt: Date;
    }[] = [];

    let running = 0;
    if (mock.monthlyPurchases > 0) {
      // Split into a few purchase events this month for a realistic history.
      const chunks = [Math.ceil(mock.monthlyPurchases * 0.5), Math.floor(mock.monthlyPurchases * 0.3)];
      chunks.push(mock.monthlyPurchases - chunks[0] - chunks[1]);
      chunks.forEach((delta, index) => {
        if (delta <= 0) return;
        running += delta;
        ledgerRows.push({
          delta,
          reason: EStudentPointReason.POS_PURCHASE,
          refId: `${mock.email}:purchase:${index}`,
          note: `Mock till purchase #${index + 1}`,
          createdAt: daysAgo(Math.min(20, 2 + index * 3)),
        });
      });
    }

    if (mock.email === 'student.redeemer@local.test') {
      const spent = 60;
      running -= spent;
      ledgerRows.push({
        delta: -spent,
        reason: EStudentPointReason.REDEMPTION,
        refId: `${mock.email}:redeem:1`,
        note: 'Mock reward redemption',
        createdAt: daysAgo(4),
      });
    }

    const adjust = mock.points - running;
    if (adjust !== 0) {
      running += adjust;
      ledgerRows.push({
        delta: adjust,
        reason: EStudentPointReason.ADJUSTMENT,
        refId: `${mock.email}:adjust`,
        note: 'Mock balance alignment',
        createdAt: daysAgo(1),
      });
    }

    ledgerRows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    let balance = 0;
    for (const row of ledgerRows) {
      balance += row.delta;
      await prisma.studentPointLedger.create({
        data: {
          clientId: client.id,
          delta: row.delta,
          balanceAfter: balance,
          reason: row.reason,
          refType: MOCK_REF,
          refId: row.refId,
          note: row.note,
          createdAt: row.createdAt,
        },
      });
    }

    await prisma.creditClient.update({
      where: { id: client.id },
      data: { pointsBalance: mock.points },
    });

    const today = dateOnly(new Date());
    const mkSub = async (opts: {
      status: ESubscriptionStatus;
      productName: string;
      productId: string | null;
      duration: number;
      unit: ESubscriptionUnit;
      unitPrice: number;
      startDate: Date;
      endDate: Date;
      note: string;
      activatedAt?: Date | null;
      amountPaid: number;
      createdAt?: Date;
    }) => {
      const total = opts.unitPrice;
      await prisma.subscription.create({
        data: {
          status: opts.status,
          clientId: client!.id,
          productId: opts.productId,
          productName: opts.productName,
          duration: opts.duration,
          unit: opts.unit,
          startDate: opts.startDate,
          endDate: opts.endDate,
          unitPrice: opts.unitPrice,
          discountType: EDiscountType.PERCENT,
          discountPct: 0,
          discountAmount: 0,
          taxRate: 0,
          subtotal: total,
          taxAmount: 0,
          total,
          amountPaid: opts.amountPaid,
          note: opts.note,
          activatedAt: opts.activatedAt ?? null,
          createdAt: opts.createdAt,
        },
      });
    };

    if (mock.pass === 'active') {
      const start = dateOnly(daysAgo(10));
      const end = dateOnly(new Date(today));
      end.setDate(end.getDate() + 20);
      await mkSub({
        status: ESubscriptionStatus.ACTIVE,
        ...fullDay,
        duration: Math.max(fullDay.duration, 30),
        unit: ESubscriptionUnit.DAY,
        startDate: start,
        endDate: end,
        note: `${MOCK_SUB_MARKER}|active`,
        activatedAt: start,
        amountPaid: fullDay.unitPrice,
        createdAt: start,
      });
    }

    if (mock.pass === 'expired') {
      const end = dateOnly(daysAgo(5));
      const start = dateOnly(daysAgo(35));
      await mkSub({
        status: ESubscriptionStatus.ACTIVE,
        ...fullDay,
        duration: 30,
        unit: ESubscriptionUnit.DAY,
        startDate: start,
        endDate: end,
        note: `${MOCK_SUB_MARKER}|expired`,
        activatedAt: start,
        amountPaid: fullDay.unitPrice,
        createdAt: start,
      });
    }

    if (mock.pass === 'today-enter') {
      // 7-day pass: ranking counts each elapsed day (1 today → 7 when the week ends).
      const sevenEnd = dateOnly(new Date(today));
      sevenEnd.setDate(sevenEnd.getDate() + 6);
      await mkSub({
        status: ESubscriptionStatus.ACTIVE,
        productId: fullDay.productId,
        productName: 'Abonnement 7 J journée complet',
        duration: 7,
        unit: ESubscriptionUnit.DAY,
        unitPrice: fullDay.unitPrice,
        startDate: today,
        endDate: sevenEnd,
        note: `${ESPACE_ENTER_NOTE}|${MOCK_SUB_MARKER}|today`,
        activatedAt: new Date(),
        amountPaid: fullDay.unitPrice,
        createdAt: new Date(),
      });
    }

    if (mock.pass === 'draft-enter') {
      await mkSub({
        status: ESubscriptionStatus.DRAFT,
        ...fullDay,
        startDate: today,
        endDate: today,
        note: `${ESPACE_ENTER_NOTE}|${MOCK_SUB_MARKER}|draft`,
        activatedAt: null,
        amountPaid: 0,
        createdAt: new Date(),
      });
    }

    const checkIns = mock.studyCheckIns ?? 0;
    for (let i = 0; i < checkIns; i++) {
      const day = dateOnly(daysAgo(3 + i * 2));
      if (day < monthStart) continue;
      await mkSub({
        status: ESubscriptionStatus.ACTIVE,
        ...halfDay,
        startDate: day,
        endDate: day,
        note: `${ESPACE_ENTER_NOTE}|${MOCK_SUB_MARKER}|hours:${i}`,
        activatedAt: day,
        amountPaid: halfDay.unitPrice,
        createdAt: new Date(day.getTime() + 10 * 60 * 60 * 1000),
      });
    }

    const presenceCount = mock.presenceDays ?? 0;
    for (let i = 0; i < presenceCount; i++) {
      const day = dateOnly(daysAgo(i));
      await prisma.studentPresenceDay.create({
        data: {
          clientId: client.id,
          day,
        },
      });
    }

    console.log(`  ✓ ${mock.email} — ${mock.note}`);
  }

  // Remove orphaned mock users if the list shrank (keep only current emails).
  const stale = await prisma.user.findMany({
    where: {
      role: 'STUDENT',
      email: { endsWith: '@local.test', notIn: emails },
    },
    select: { id: true, email: true, creditClientId: true },
  });
  for (const user of stale) {
    if (user.creditClientId) {
      await prisma.studentPointLedger.deleteMany({ where: { clientId: user.creditClientId, refType: MOCK_REF } });
      await prisma.subscription.deleteMany({
        where: { clientId: user.creditClientId, note: { contains: MOCK_SUB_MARKER } },
      });
    }
    await prisma.user.delete({ where: { id: user.id } });
    if (user.creditClientId) {
      await prisma.creditClient.delete({ where: { id: user.creditClientId } }).catch(() => undefined);
    }
    console.log(`  ✗ removed stale ${user.email}`);
  }

  console.log('');
  console.log(`Password for all mock students: ${ESPACE_MOCK_PASSWORD}`);
  console.log('Accounts:');
  for (const s of ESPACE_MOCK_STUDENTS) {
    console.log(`  - ${s.email}`);
  }
};
