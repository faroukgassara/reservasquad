import { assertNoHistory } from 'src/common/history/assert-no-history';
import { roundMoney, sumMoney } from 'src/common/utils/money';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from 'src/prisma/prisma.service';
import { ERole, EStatus, Prisma } from 'src/generated/prisma/client';
import { normalizeEmail } from 'src/common/utils/email.util';
import { paginatedResponse, ProxyPrismaModel } from 'src/common/pagination/proxy';
import { buildAndFilters, composeWhere } from 'src/common/pagination/prisma-query.builder';
import { PaginationData } from 'src/common/pagination/types';
import {
  CreateCreditClientDto,
  UpdateCreditClientDto,
} from 'src/dto/credit/creditClient.dto';
import { CreateCreditDto, CreateCreditPaymentDto } from 'src/dto/credit/credit.dto';
import { AuditService } from '../audit/audit.service';
import { formatAuditDate, formatAuditMoney } from 'src/common/utils/audit-format.util';
import { IEnv } from 'src/common/env/env';
import { randomUUID } from 'node:crypto';
import { clientHistory } from '../growth/client-history';
import { lockDocuments } from '../pos/row-locks';
import { undoAccountSale } from '../pos/undo-account-sale';

const ENTITY_TYPE = 'CREDIT';
const CREDIT_ERROR_REGISTER_PAYMENT = 'Register payments must be refunded from the register';

const activePayments = {
  where: { deletedAt: null },
  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
} satisfies Prisma.Credit$paymentsArgs;

type CreditWithPayments = Prisma.CreditGetPayload<{
  include: { payments: typeof activePayments; client: true };
}>;

interface CreditTotals {
  totalCredit: number;
  totalPaid: number;
  remaining: number;
}

@Injectable()
export class CreditService {
  private readonly config: IEnv;

  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {
    this.config = this.configService.get<IEnv>('env');
  }

  private toDateOnly(value: string): Date {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException('Invalid date');
    }
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private creditTotals(credit: Pick<CreditWithPayments, 'amount' | 'payments'>): CreditTotals {
    const totalCredit = roundMoney(credit.amount);
    const totalPaid = sumMoney(credit.payments.map((p) => p.amount));
    return { totalCredit, totalPaid, remaining: sumMoney([totalCredit, -totalPaid]) };
  }

  private sumTotals(items: CreditTotals[]): CreditTotals {
    return {
      totalCredit: sumMoney(items.map((item) => item.totalCredit)),
      totalPaid: sumMoney(items.map((item) => item.totalPaid)),
      remaining: sumMoney(items.map((item) => item.remaining)),
    };
  }

  private async log(
    entityId: string,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    summary: string,
    actorId?: string,
    metadata?: Prisma.InputJsonValue,
  ) {
    await this.auditService.log({
      entityType: ENTITY_TYPE,
      entityId,
      action,
      userId: actorId,
      summary,
      metadata,
    });
  }

  async createClient(dto: CreateCreditClientDto, actorId?: string) {
    const client = await this.prismaService.creditClient.create({
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        phone: dto.phone?.replaceAll(/\s+/g, '') || null,
        email: dto.email?.trim() || null,
        address: dto.address?.trim() || null,
        taxId: dto.taxId?.trim() || null,
        cin: dto.cin?.trim() || null,
      },
    });
    const phonePart = client.phone ? ` (${client.phone})` : '';
    await this.log(
      client.id,
      'CREATE',
      `Client de crédit créé : ${client.firstName} ${client.lastName}${phonePart}`,
      actorId,
      { clientId: client.id, name: `${client.firstName} ${client.lastName}`, phone: client.phone },
    );
    return client;
  }

  async updateClient(id: string, dto: UpdateCreditClientDto, actorId?: string) {
    await this.getClientById(id);
    const client = await this.prismaService.creditClient.update({
      where: { id },
      data: {
        ...(dto.firstName !== undefined && { firstName: dto.firstName.trim() }),
        ...(dto.lastName !== undefined && { lastName: dto.lastName.trim() }),
        ...(dto.phone !== undefined && {
          phone: dto.phone?.replaceAll(/\s+/g, '') || null,
        }),
        ...(dto.email !== undefined && { email: dto.email?.trim() || null }),
        ...(dto.address !== undefined && { address: dto.address?.trim() || null }),
        ...(dto.taxId !== undefined && { taxId: dto.taxId?.trim() || null }),
        ...(dto.cin !== undefined && { cin: dto.cin?.trim() || null }),
        ...(dto.newsletterOptOut !== undefined && { newsletterOptOut: dto.newsletterOptOut }),
      },
    });
    await this.log(
      client.id,
      'UPDATE',
      `Client de crédit modifié : ${client.firstName} ${client.lastName}`,
      actorId,
      { clientId: client.id, name: `${client.firstName} ${client.lastName}` },
    );
    return client;
  }

  async getClientById(id: string) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id, deletedAt: null },
    });
    if (!client) throw new NotFoundException('Credit client not found');
    return client;
  }

  async deleteClient(id: string, actorId?: string) {
    await this.getClientById(id);
    const client = await this.prismaService.creditClient.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.log(
      client.id,
      'DELETE',
      `Deleted credit client ${client.firstName} ${client.lastName}`,
      actorId,
    );
    return client;
  }

  async getDeletedClientById(id: string) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id, deletedAt: { not: null } },
    });
    if (!client) throw new NotFoundException('Deleted credit client not found');
    return client;
  }

  async listDeletedClients(
    pagination: PaginationData,
    orderBy: Record<string, unknown>[],
    search?: Prisma.CreditClientWhereInput,
  ) {
    const andWhere = buildAndFilters(search);
    const proxied = ProxyPrismaModel(this.prismaService.creditClient as any);
    return proxied.findManyPaginated(
      {
        where: composeWhere({ deletedAt: { not: null } }, andWhere),
        orderBy,
      },
      pagination,
    );
  }

  async restoreClient(id: string, actorId?: string) {
    await this.getDeletedClientById(id);
    const restored = await this.prismaService.creditClient.update({
      where: { id },
      data: { deletedAt: null },
    });
    await this.log(
      restored.id,
      'UPDATE',
      `Client de crédit restauré : ${restored.firstName} ${restored.lastName}`,
      actorId,
    );
    return restored;
  }

  async hardDeleteClient(id: string, actorId?: string) {
    const existing = await this.getDeletedClientById(id);
    const where = { clientId: id };
    assertNoHistory('client', {
      debts: await this.prismaService.credit.count({ where }),
      'till sales': await this.prismaService.posOrder.count({ where: { creditClientId: id } }),
      'sale orders': await this.prismaService.saleOrder.count({ where }),
      invoices: await this.prismaService.invoice.count({ where }),
      subscriptions: await this.prismaService.subscription.count({ where }),
      'point movements': await this.prismaService.studentPointLedger.count({ where }),
    });
    const removed = await this.prismaService.creditClient.delete({
      where: { id },
    });
    await this.log(
      id,
      'DELETE',
      `Client de crédit supprimé définitivement : ${existing.firstName} ${existing.lastName}`,
      actorId,
    );
    return removed;
  }

  /** What each client with a credit owes, added up by the database (deleted clients left out). */
  private async debts(): Promise<(CreditTotals & { clientId: string })[]> {
    const rows = await this.prismaService.$queryRaw<
      { clientId: string; totalCredit: Prisma.Decimal; totalPaid: Prisma.Decimal }[]
    >`
      SELECT m."clientId", SUM(m."credit") AS "totalCredit", SUM(m."paid") AS "totalPaid"
      FROM (
        SELECT c."clientId", c."amount" AS "credit", 0 AS "paid"
        FROM "Credit" c
        WHERE c."deletedAt" IS NULL
        UNION ALL
        SELECT c."clientId", 0, p."amount"
        FROM "CreditPayment" p
        JOIN "Credit" c ON c."id" = p."creditId" AND c."deletedAt" IS NULL
        WHERE p."deletedAt" IS NULL
      ) m
      JOIN "CreditClient" cc ON cc."id" = m."clientId" AND cc."deletedAt" IS NULL
      GROUP BY m."clientId"`;
    return rows.map(({ clientId, totalCredit, totalPaid }) => ({
      clientId,
      totalCredit: roundMoney(totalCredit),
      totalPaid: roundMoney(totalPaid),
      remaining: roundMoney(new Prisma.Decimal(totalCredit).minus(totalPaid)),
    }));
  }

  /** A debt is computed from credits and payments, so this ordering is done here, then paged. */
  private async pageClientsByDebt(
    where: Prisma.CreditClientWhereInput,
    direction: 'asc' | 'desc',
    { page, perPage }: PaginationData,
  ) {
    const [matching, debts] = await Promise.all([
      this.prismaService.creditClient.findMany({
        where,
        select: { id: true },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
      }),
      this.debts(),
    ]);
    const ids = matching.map((client) => client.id);
    const remaining = new Map(debts.map((debt) => [debt.clientId, debt.remaining]));
    const sign = direction === 'asc' ? 1 : -1;
    // Array sort is stable: clients owing the same stay in alphabetical order.
    ids.sort((x, y) => sign * ((remaining.get(x) ?? 0) - (remaining.get(y) ?? 0)));

    const pageIds = ids.slice((page - 1) * perPage, page * perPage);
    const rows = await this.prismaService.creditClient.findMany({
      where: { id: { in: pageIds } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const lastPage = Math.ceil(ids.length / perPage);
    const Response = paginatedResponse<unknown>();
    return new Response(
      pageIds.flatMap((id) => byId.get(id) ?? []),
      ids.length,
      page < lastPage,
      lastPage,
      page,
      perPage,
    );
  }

  async listClients(
    pagination: PaginationData,
    orderBy: Record<string, unknown>[],
    search?: Prisma.CreditClientWhereInput,
    filter?: string,
  ) {
    const andWhere = buildAndFilters(search);
    let idFilter: Prisma.StringFilter | undefined;

    if (filter === 'with_balance' || filter === 'settled') {
      const withBal = (await this.debts()).filter((debt) => debt.remaining > 0).map((debt) => debt.clientId);
      if (filter === 'with_balance') {
        idFilter = { in: withBal };
      } else {
        idFilter = { notIn: withBal };
      }
    } else if (filter === 'has_credit') {
      const credits = await this.prismaService.credit.findMany({
        where: { deletedAt: null, client: { deletedAt: null } },
        select: { clientId: true },
        distinct: ['clientId'],
      });
      idFilter = { in: credits.map((c) => c.clientId) };
    }

    const proxied = ProxyPrismaModel(this.prismaService.creditClient as any);
    const whereCondition = idFilter
      ? composeWhere({ deletedAt: null, id: idFilter }, andWhere)
      : composeWhere({ deletedAt: null }, andWhere);

    let resolvedOrderBy = orderBy;
    if (Array.isArray(orderBy)) {
      resolvedOrderBy = orderBy.flatMap((o) => {
        if (o && typeof o === 'object') {
          if ('name' in o) {
            const dir = (o as any).name;
            return [{ firstName: dir }, { lastName: dir }];
          }
          if ('firstName' in o) {
            const dir = (o as any).firstName;
            return [{ firstName: dir }, { lastName: dir }];
          }
        }
        return [o];
      });
    }

    const debtOrder = orderBy.find((o) => o && 'remaining' in o)?.remaining as
      | 'asc'
      | 'desc'
      | undefined;
    const page = debtOrder
      ? await this.pageClientsByDebt(whereCondition, debtOrder, pagination)
      : await proxied.findManyPaginated(
          {
            where: whereCondition,
            // The id settles equal names, so no client is skipped or repeated between two pages.
            orderBy: [...resolvedOrderBy, { id: 'asc' }],
          },
          pagination,
        );

    const clients = page.data as { id: string }[];
    const clientIds = clients.map((client) => client.id);
    const [credits, accounts] = await Promise.all([
      this.prismaService.credit.findMany({
        where: { deletedAt: null, clientId: { in: clientIds } },
        include: { payments: activePayments },
      }),
      // The photo belongs to the client's student account; a client without one has none.
      this.prismaService.user.findMany({
        where: { creditClientId: { in: clientIds } },
        select: { creditClientId: true, imageUrl: true, email: true },
      }),
    ]);

    const totalsByClient = new Map<string, CreditTotals[]>();
    for (const credit of credits) {
      const list = totalsByClient.get(credit.clientId) ?? [];
      list.push(this.creditTotals(credit));
      totalsByClient.set(credit.clientId, list);
    }

    const accountByClient = new Map(accounts.map((a) => [a.creditClientId, a]));

    return {
      ...page,
      data: clients.map((client) => {
        const list = totalsByClient.get(client.id) ?? [];
        const account = accountByClient.get(client.id);
        const imageUrl = account?.imageUrl?.trim() || null;
        const accountEmail = account?.email ?? null;
        return { ...client, imageUrl, accountEmail, creditCount: list.length, ...this.sumTotals(list) };
      }),
    };
  }

  async getClientDetail(id: string) {
    const client = await this.getClientById(id);
    const account = await this.prismaService.user.findFirst({
      where: { creditClientId: id, deletedAt: null },
      select: { imageUrl: true, role: true },
    });
    const credits = await this.prismaService.credit.findMany({
      where: { clientId: id, deletedAt: null },
      include: { payments: activePayments },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    const creditsWithTotals = credits.map((credit) => ({
      ...credit,
      ...this.creditTotals(credit),
    }));
    return {
      ...client,
      imageUrl: account?.imageUrl?.trim() || null,
      // The photo lives on the student account, so only a client who has one can be given a photo.
      canSetPhoto: account?.role === ERole.STUDENT,
      history: await clientHistory(this.prismaService, id),
      ...this.sumTotals(creditsWithTotals),
      credits: creditsWithTotals,
    };
  }

  /**
   * Ensures the client has an espaceToken and returns the public join URL for QR display.
   * Existing clients do not self-register — they scan this QR to complete profile or sign in.
   */
  /**
   * An admin sets the password a client uses in the student space.
   * - The client has a student account: its password is replaced and every device signed in to it
   *   is signed out (token version bump).
   * - No account yet: one is created with the client's email, active at once.
   * The password itself is never logged.
   */
  async setClientPassword(clientId: string, password: string, actorId?: string) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id: clientId, deletedAt: null },
      include: { user: { select: { id: true, role: true, email: true, deletedAt: true } } },
    });
    if (!client) throw new NotFoundException('Client not found');

    const passwordHash = await bcrypt.hash(password, 12);
    const name = `${client.firstName} ${client.lastName}`.trim();

    if (client.user && !client.user.deletedAt) {
      // Only student-space accounts: this must never become a way to change a staff password.
      if (client.user.role !== ERole.STUDENT) {
        throw new BadRequestException('This client is linked to a staff account; change it from the users page');
      }
      await this.prismaService.user.update({
        where: { id: client.user.id },
        data: { password: passwordHash, tokenVersion: { increment: 1 } },
      });
      await this.log(client.id, 'UPDATE', `Mot de passe de l'espace étudiant modifié par l'administration : ${name}`, actorId);
      return { created: false, email: client.user.email };
    }

    const email = client.email ? normalizeEmail(client.email) : '';
    if (!email) {
      throw new BadRequestException('Add an email address to this client before setting a password');
    }
    const emailOwner = await this.prismaService.user.findUnique({ where: { email } });
    if (emailOwner) {
      throw new ConflictException('This email is already used by another account');
    }
    const phone = client.phone?.replaceAll(/\s+/g, '') || null;
    // Phone numbers are unique per account: keep it off the new account rather than fail.
    const phoneTaken = phone ? await this.prismaService.user.findUnique({ where: { phone } }) : null;

    await this.prismaService.user.create({
      data: {
        firstName: client.firstName,
        lastName: client.lastName,
        email,
        phone: phoneTaken ? null : phone,
        password: passwordHash,
        status: EStatus.ACTIVE,
        imageUrl: '',
        role: ERole.STUDENT,
        creditClientId: client.id,
      },
    });
    await this.log(
      client.id,
      'UPDATE',
      `Compte espace étudiant créé par l'administration avec un mot de passe : ${name}`,
      actorId,
    );
    return { created: true, email };
  }

  /**
   * An admin replaces the profile photo of a client's student account.
   * `store` writes the file and returns its path; it only runs once the account is accepted.
   */
  async setClientPhoto(clientId: string, store: () => Promise<string>, actorId?: string) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id: clientId, deletedAt: null },
      include: { user: { select: { id: true, role: true, deletedAt: true } } },
    });
    if (!client) throw new NotFoundException('Client not found');
    if (!client.user || client.user.deletedAt) {
      throw new BadRequestException('This client has no student account to put a photo on');
    }
    // Same rule as the password: this must never become a way to change a staff account.
    if (client.user.role !== ERole.STUDENT) {
      throw new BadRequestException('This client is linked to a staff account; change it from the users page');
    }
    const imageUrl = await store();
    await this.prismaService.user.update({ where: { id: client.user.id }, data: { imageUrl } });
    const name = `${client.firstName} ${client.lastName}`.trim();
    await this.log(client.id, 'UPDATE', `Photo de profil modifiée par l'administration : ${name}`, actorId);
    return { imageUrl };
  }

  async getEspaceInviteQr(clientId: string) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id: clientId, deletedAt: null },
      include: { user: { select: { id: true, status: true, email: true } } },
    });
    if (!client) throw new NotFoundException('Client not found');

    let espaceToken = client.espaceToken;
    if (!espaceToken) {
      espaceToken = randomUUID();
      await this.prismaService.creditClient.update({
        where: { id: client.id },
        data: { espaceToken },
      });
    }

    const frontUrl = this.config.FRONT_URL?.replace(/\/$/, '') || 'http://localhost:3000';
    const inviteUrl = `${frontUrl}/espace/join/${espaceToken}`;
    const status = !client.user
      ? 'needs_profile'
      : client.user.status === 'ACTIVE'
        ? 'ready'
        : 'needs_activation';

    return {
      clientId: client.id,
      firstName: client.firstName,
      lastName: client.lastName,
      email: client.email,
      espaceToken,
      inviteUrl,
      status,
    };
  }

  async getSummary() {
    const debts = await this.debts();
    return { ...this.sumTotals(debts), clientsWithBalance: debts.filter((debt) => debt.remaining > 0).length };
  }

  private async getCreditWithPayments(
    id: string,
    db: Prisma.TransactionClient = this.prismaService,
  ): Promise<CreditWithPayments> {
    const credit = await db.credit.findFirst({
      where: { id, deletedAt: null, client: { deletedAt: null } },
      include: { payments: activePayments, client: true },
    });
    if (!credit) throw new NotFoundException('Credit not found');
    return credit;
  }

  async createCredit(dto: CreateCreditDto, actorId?: string) {
    const client = await this.getClientById(dto.clientId);
    const credit = await this.prismaService.$transaction(async (tx) => {
      const product = dto.productId
        ? await tx.posProduct.findFirst({
            where: { id: dto.productId, deletedAt: null },
            select: { id: true, name: true, price: true },
          })
        : null;
      if (dto.productId && !product) throw new BadRequestException('Product not found');

      const quantity = product ? Number(dto.quantity) : null;
      const amount = product ? roundMoney(Number(product.price) * quantity!) : Number(dto.amount);
      if (amount <= 0) throw new BadRequestException('Credit amount must be positive');
      const productLabel = product && (quantity === 1 ? product.name : `${quantity} x ${product.name}`);

      if (product) {
        await tx.posProduct.update({
          where: { id: product.id },
          data: { stockQty: { decrement: quantity! } },
        });
      }
      return tx.credit.create({
        data: {
          clientId: client.id,
          date: this.toDateOnly(dto.date),
          amount: amount.toFixed(3),
          description: dto.description?.trim() || productLabel || null,
          productId: product?.id ?? null,
          quantity,
        },
      });
    });
    const descPart = credit.description ? ` · Motif : "${credit.description}"` : '';
    await this.log(
      credit.id,
      'CREATE',
      `Crédit accordé : ${client.firstName} ${client.lastName} · Montant : ${formatAuditMoney(credit.amount)}${descPart} · Date : ${formatAuditDate(credit.date)}`,
      actorId,
      {
        creditId: credit.id,
        clientId: client.id,
        clientName: `${client.firstName} ${client.lastName}`,
        amount: Number(credit.amount),
        date: credit.date,
      },
    );
    return credit;
  }

  async deleteCredit(id: string, actorId?: string) {
    await this.getCreditWithPayments(id);
    const { credit, undone } = await this.prismaService.$transaction(async (tx) => {
      // A pass or order put on the account counts as paid: without its debt, it is unpaid again.
      const undone = await undoAccountSale(tx, id);
      const claimed = await tx.credit.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (claimed.count !== 1) throw new NotFoundException('Credit not found');
      const deleted = await tx.credit.findUniqueOrThrow({ where: { id } });
      if (deleted.productId && deleted.quantity) {
        await tx.posProduct.update({
          where: { id: deleted.productId },
          data: { stockQty: { increment: deleted.quantity } },
        });
      }
      return { credit: deleted, undone };
    });
    const undonePart = undone ? ` · ${undone.document} de nouveau à encaisser` : '';
    await this.log(
      credit.id,
      'DELETE',
      `Crédit supprimé · Montant : ${formatAuditMoney(credit.amount)}${undonePart}`,
      actorId,
      { creditId: credit.id, amount: Number(credit.amount) },
    );
    return credit;
  }

  async addPayment(creditId: string, dto: CreateCreditPaymentDto, actorId?: string) {
    const { credit, remaining, payment } = await this.prismaService.$transaction(async (tx) => {
      await lockDocuments(tx, { creditIds: [creditId] });
      const credit = await this.getCreditWithPayments(creditId, tx);
      const { remaining } = this.creditTotals(credit);
      if (roundMoney(dto.amount) > remaining) {
        throw new BadRequestException('Payment exceeds the remaining amount');
      }
      const payment = await tx.creditPayment.create({
        data: {
          creditId,
          date: this.toDateOnly(dto.date),
          amount: Number(dto.amount).toFixed(3),
          note: dto.note?.trim() || null,
        },
      });
      return { credit, remaining, payment };
    });
    const clientName = `${credit.client.firstName} ${credit.client.lastName}`.trim();
    const remainingAfter = roundMoney(remaining - Number(payment.amount));
    await this.log(
      creditId,
      'UPDATE',
      `Règlement de crédit enregistré : Client ${clientName} · Montant réglé : ${formatAuditMoney(payment.amount)} (Reste dû : ${formatAuditMoney(remainingAfter)}) · Date : ${formatAuditDate(payment.date)}`,
      actorId,
      {
        creditId,
        paymentId: payment.id,
        clientName,
        amount: Number(payment.amount),
        remainingAfter,
      },
    );
    return payment;
  }

  async deletePayment(id: string, actorId?: string) {
    const payment = await this.prismaService.creditPayment.findFirst({
      where: { id, deletedAt: null },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.posOrderLineId) {
      throw new BadRequestException(CREDIT_ERROR_REGISTER_PAYMENT);
    }
    const deleted = await this.prismaService.creditPayment.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await this.log(
      payment.creditId,
      'UPDATE',
      `Règlement de crédit supprimé · Montant : ${formatAuditMoney(payment.amount)}`,
      actorId,
      { paymentId: payment.id, amount: Number(payment.amount) },
    );
    return deleted;
  }
}
