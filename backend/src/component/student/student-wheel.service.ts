import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { ENotificationType, EStudentPointReason, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  ESPACE_WHEEL_REWARD_NOTE,
  formatSaleNumber,
  formatSubscriptionNumber,
  round3,
} from 'src/component/pos/pos.utils';
import type { PaginationData } from 'src/common/pagination/types';
import type { UpdateWheelSettingsDto, WheelHistoryQueryDto } from 'src/dto/student/wheel.dto';
import { NotificationService } from '../notification/notification.service';
import { wheelPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { toPoints } from './student-points.rules';
import { lockClientRow } from './student-points.service';
import { createRewardOrder, createRewardPass } from './student-reward-documents';
import { drawSlice, freeSpinState, parseSlices, wheelProblem, type WheelSlice } from './student-wheel.rules';
import { tunisDayRange } from './tunis-time';

const SETTINGS_ID = 'default';

export interface WheelSettingsView {
  enabled: boolean;
  freeSpins: number;
  spinCost: number;
  slices: WheelSlice[];
}

type DbClient = Prisma.TransactionClient | PrismaService;

/** What a winning slice created, for the staff notification. */
interface PrizeDocument {
  kind: 'buvette' | 'pass';
  id: string;
  number: number;
  productName: string;
}

@Injectable()
export class StudentWheelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly pushService: PushService,
  ) {}

  async getSettings(): Promise<WheelSettingsView> {
    const where = { id: SETTINGS_ID };
    const row =
      (await this.prisma.wheelSettings.findUnique({ where })) ??
      (await this.prisma.wheelSettings.upsert({ where, create: where, update: {} }));
    return {
      enabled: row.enabled,
      freeSpins: row.freeSpins,
      spinCost: toPoints(row.spinCost),
      slices: parseSlices(row.slices),
    };
  }

  async updateSettings(dto: UpdateWheelSettingsDto, actorId?: string): Promise<WheelSettingsView> {
    const slices = parseSlices(dto.slices);
    if (slices.length !== dto.slices.length) throw new BadRequestException('Some slices are incomplete');
    // A switched-off wheel may be saved half-built; a live one has to work.
    const problem = dto.enabled ? wheelProblem(slices) : null;
    if (problem) throw new BadRequestException(problem);

    const before = await this.getSettings();
    const data = {
      enabled: dto.enabled,
      freeSpins: dto.freeSpins,
      spinCost: round3(dto.spinCost),
      slices: slices as unknown as Prisma.InputJsonValue,
      updatedById: actorId ?? null,
    };
    await this.prisma.wheelSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...data },
      update: data,
    });
    const after = await this.getSettings();
    // Students hear about a live wheel only, and only when the save really changed it.
    if (after.enabled && JSON.stringify(after) !== JSON.stringify(before)) {
      void this.pushService.notifyAllStudents(wheelPush(!before.enabled));
    }
    return after;
  }

  /** What the student's screen needs. The chances stay on the server. */
  async getState(userId: string) {
    const [client, settings] = await Promise.all([this.resolveClient(userId), this.getSettings()]);
    return this.stateFor(client.id, settings, this.prisma);
  }

  async spin(userId: string, pay: boolean) {
    const client = await this.resolveClient(userId);
    const settings = await this.getSettings();
    if (!settings.enabled || wheelProblem(settings.slices)) {
      throw new BadRequestException('The wheel is not available');
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      // One spin at a time per student: two taps can't both use the last free spin.
      await lockClientRow(tx, client.id);
      const free = freeSpinState(settings.freeSpins, await this.latestWindow(client.id, tx), new Date());
      const paid = free.left === 0;
      if (paid && !pay) throw new ConflictException('No free spins left');

      const { slice, product } = await this.draw(settings.slices, tx);
      const spin = await tx.studentWheelSpin.create({
        data: {
          clientId: client.id,
          windowStartedAt: paid ? null : free.windowStartedAt,
          cost: paid ? settings.spinCost : 0,
          sliceKey: slice.key,
          label: slice.label,
          prizeKind: slice.kind,
          points: slice.points ?? null,
          productId: slice.productId ?? null,
        },
      });

      if (paid) await this.charge(tx, client.id, settings.spinCost, spin.id);

      let document: PrizeDocument | null = null;
      if (slice.kind === 'points') {
        await this.movePoints(tx, client.id, slice.points!, EStudentPointReason.WHEEL_PRIZE, spin.id, slice.label);
      } else if (product) {
        const owner = { clientId: client.id, userId, note: ESPACE_WHEEL_REWARD_NOTE };
        if (slice.kind === 'pass') {
          const pass = await createRewardPass(tx, owner, product);
          document = { kind: 'pass', id: pass.id, number: pass.number, productName: pass.productName };
        } else {
          const order = await createRewardOrder(tx, owner, product);
          document = { kind: 'buvette', id: order.id, number: order.number, productName: product.name };
        }
        await tx.studentWheelSpin.update({
          where: { id: spin.id },
          data: { refType: document.kind === 'pass' ? 'Subscription' : 'SaleOrder', refId: document.id },
        });
      }

      return { slice, paid, document };
    });

    if (outcome.document) await this.notifyStaff(client, outcome.slice, outcome.document);

    return {
      sliceKey: outcome.slice.key,
      label: outcome.slice.label,
      kind: outcome.slice.kind,
      points: outcome.slice.points ?? null,
      paid: outcome.paid,
      state: await this.stateFor(client.id, settings, this.prisma),
    };
  }

  /** Every spin, newest first, with who spun, what they won and whether the prize was collected. */
  async history(pagination: PaginationData, filters: WheelHistoryQueryDto = {}) {
    const tokens = (filters.search ?? '').trim().split(/\s+/).filter(Boolean);
    const and: Prisma.StudentWheelSpinWhereInput[] = tokens.map((token) => ({
      client: {
        OR: [
          { firstName: { contains: token, mode: 'insensitive' as const } },
          { lastName: { contains: token, mode: 'insensitive' as const } },
        ],
      },
    }));
    if (filters.spin) and.push({ cost: filters.spin === 'paid' ? { gt: 0 } : 0 });
    if (filters.status) {
      // A buvette prize is handed over at the till; the spin only knows the order it created.
      const orders = await this.prisma.saleOrder.findMany({
        where: {
          deletedAt: null,
          note: ESPACE_WHEEL_REWARD_NOTE,
          handedOverAt: filters.status === 'handedOver' ? { not: null } : null,
        },
        select: { id: true },
      });
      and.push({ refType: 'SaleOrder', refId: { in: orders.map((order) => order.id) } });
    }
    if (filters.dateFrom || filters.dateTo) {
      and.push({
        createdAt: {
          ...(filters.dateFrom && { gte: tunisDayRange(new Date(filters.dateFrom)).start }),
          ...(filters.dateTo && { lt: tunisDayRange(new Date(filters.dateTo)).end }),
        },
      });
    }
    const where: Prisma.StudentWheelSpinWhereInput = {
      ...(filters.prizeKind && { prizeKind: filters.prizeKind }),
      ...(filters.result && { prizeKind: filters.result === 'lost' ? 'nothing' : { not: 'nothing' } }),
      ...(and.length && { AND: and }),
    };

    const [spins, total] = await Promise.all([
      this.prisma.studentWheelSpin.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (pagination.page - 1) * pagination.perPage,
        take: pagination.perPage,
        include: { client: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.studentWheelSpin.count({ where }),
    ]);

    const idsOf = (refType: string) =>
      spins.flatMap((spin) => (spin.refType === refType && spin.refId ? [spin.refId] : []));
    const productIds = spins.flatMap((spin) => (spin.productId ? [spin.productId] : []));
    const [products, orders, passes] = await Promise.all([
      this.prisma.posProduct.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } }),
      this.prisma.saleOrder.findMany({
        where: { id: { in: idsOf('SaleOrder') } },
        select: { id: true, number: true, handedOverAt: true },
      }),
      this.prisma.subscription.findMany({
        where: { id: { in: idsOf('Subscription') } },
        select: { id: true, number: true },
      }),
    ]);
    const productName = new Map(products.map((p) => [p.id, p.name]));
    const orderById = new Map(orders.map((o) => [o.id, o]));
    const passById = new Map(passes.map((p) => [p.id, p]));

    return {
      data: spins.map((spin) => {
        const order = spin.refType === 'SaleOrder' && spin.refId ? orderById.get(spin.refId) : undefined;
        const pass = spin.refType === 'Subscription' && spin.refId ? passById.get(spin.refId) : undefined;
        return {
          id: spin.id,
          createdAt: spin.createdAt.toISOString(),
          client: spin.client,
          label: spin.label,
          prizeKind: spin.prizeKind,
          points: spin.points == null ? null : toPoints(spin.points),
          cost: toPoints(spin.cost),
          productName: spin.productId ? (productName.get(spin.productId) ?? null) : null,
          documentNumber: order ? formatSaleNumber(order.number) : pass ? formatSubscriptionNumber(pass.number) : null,
          // Only a buvette prize is handed over; a pass is applied on the spot.
          handedOver: order ? order.handedOverAt != null : null,
        };
      }),
      meta: { total, page: pagination.page, perPage: pagination.perPage },
    };
  }

  private async stateFor(clientId: string, settings: WheelSettingsView, db: DbClient) {
    const [client, latest] = await Promise.all([
      db.creditClient.findUniqueOrThrow({ where: { id: clientId }, select: { pointsBalance: true } }),
      this.latestWindow(clientId, db),
    ]);
    const free = freeSpinState(settings.freeSpins, latest, new Date());
    return {
      enabled: settings.enabled && !wheelProblem(settings.slices),
      slices: settings.slices.map(({ key, label, kind }) => ({ key, label, kind })),
      freeSpins: settings.freeSpins,
      freeSpinsLeft: free.left,
      nextFreeAt: free.nextFreeAt?.toISOString() ?? null,
      spinCost: settings.spinCost,
      balance: toPoints(client.pointsBalance),
    };
  }

  private async latestWindow(clientId: string, db: DbClient) {
    const last = await db.studentWheelSpin.findFirst({
      where: { clientId, windowStartedAt: { not: null } },
      orderBy: { windowStartedAt: 'desc' },
      select: { windowStartedAt: true },
    });
    if (!last?.windowStartedAt) return null;
    const used = await db.studentWheelSpin.count({
      where: { clientId, windowStartedAt: last.windowStartedAt },
    });
    return { startedAt: last.windowStartedAt, used };
  }

  /**
   * Draws a slice. A product prize that can't be given (removed, wrong type, out of stock)
   * turns into one of the "nothing" slices.
   */
  private async draw(slices: WheelSlice[], tx: Prisma.TransactionClient) {
    const slice = drawSlice(slices, randomInt(0, 100_000) / 1000);
    if (slice.kind !== 'buvette' && slice.kind !== 'pass') return { slice, product: null };

    const product = await tx.posProduct.findFirst({
      where: {
        id: slice.productId,
        deletedAt: null,
        subscriptionDuration: slice.kind === 'pass' ? { not: null } : null,
      },
    });
    const soldOut = slice.kind === 'buvette' && product?.type === 'STOCKABLE' && Number(product.stockQty) < 1;
    if (product && !soldOut) return { slice, product };

    const nothing = slices.filter((s) => s.kind === 'nothing');
    return { slice: nothing[randomInt(0, nothing.length)], product: null };
  }

  private async charge(tx: Prisma.TransactionClient, clientId: string, cost: number, spinId: string) {
    // Check and deduct in one statement, so the balance can't go negative.
    const updated = await tx.creditClient.updateMany({
      where: { id: clientId, deletedAt: null, pointsBalance: { gte: cost } },
      data: { pointsBalance: { decrement: cost } },
    });
    if (updated.count !== 1) throw new BadRequestException('Insufficient points');
    await this.record(tx, clientId, -cost, EStudentPointReason.WHEEL_SPIN, spinId);
  }

  private async movePoints(
    tx: Prisma.TransactionClient,
    clientId: string,
    delta: number,
    reason: EStudentPointReason,
    spinId: string,
    note: string,
  ) {
    await tx.creditClient.update({ where: { id: clientId }, data: { pointsBalance: { increment: delta } } });
    await this.record(tx, clientId, delta, reason, spinId, note);
  }

  private async record(
    tx: Prisma.TransactionClient,
    clientId: string,
    delta: number,
    reason: EStudentPointReason,
    spinId: string,
    note?: string,
  ) {
    const row = await tx.creditClient.findUniqueOrThrow({
      where: { id: clientId },
      select: { pointsBalance: true },
    });
    await tx.studentPointLedger.create({
      data: {
        clientId,
        delta,
        balanceAfter: toPoints(row.pointsBalance),
        reason,
        refType: 'WheelSpin',
        refId: spinId,
        note,
      },
    });
  }

  private async resolveClient(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { creditClient: { select: { id: true, firstName: true, lastName: true, deletedAt: true } } },
    });
    const client = user?.creditClient;
    if (!client || client.deletedAt) throw new ForbiddenException('No client linked');
    return client;
  }

  private async notifyStaff(
    client: { id: string; firstName: string; lastName: string },
    slice: WheelSlice,
    document: PrizeDocument,
  ) {
    const clientName = `${client.firstName} ${client.lastName}`.trim();
    const number =
      document.kind === 'pass' ? formatSubscriptionNumber(document.number) : formatSaleNumber(document.number);
    await this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_REWARD_REDEEMED,
      title: `Gain à la roue — ${clientName}`,
      body: `${slice.label} · ${document.productName} · ${number}`,
      data: {
        kind: `wheel-${document.kind}`,
        label: slice.label,
        ...(document.kind === 'pass' ? { subscriptionId: document.id } : { saleOrderId: document.id }),
        number: document.number,
        productName: document.productName,
        clientId: client.id,
        clientName,
      },
    });
  }
}
