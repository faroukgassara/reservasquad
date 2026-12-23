import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { EmailService } from 'src/common/email/email.service';
import { IEnv } from 'src/common/env/env';
import { consumeAttempt } from 'src/common/guards/rate-limit.guard';
import type { CreateVisitRequestDto, VisitRequestStatusDto } from 'src/dto/growth/visit-request.dto';
import type { Prisma, VisitRequest } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { round3 } from '../pos/pos.utils';
import { clientPurchases } from './client-purchases';
import { cleanSource, internationalPhone, isAllowedVisitDate, whatsappNumber } from './visit-request.rules';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** More than this in an hour is not our visitors, whatever numbers they give. */
const MAX_PER_HOUR = 60;
/** The same mailbox sends the passwords: a flood must not get it blocked. The menu counts the other requests. */
const MAILS_PER_HOUR = 5;
/** Closed requests stay on the page this long. */
const CLOSED_SHOWN_DAYS = 180;

const MOMENT_FR: Record<string, string> = { MORNING: 'le matin', AFTERNOON: 'l’après-midi', EVENING: 'le soir' };
const dayKey = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

type CustomerRow = { requestId: string; clientId: string; firstName: string; lastName: string; count: number; amount: unknown };

/** People who asked to come, from the public page: who waits for an answer, who came, who became a customer. */
@Injectable()
export class VisitRequestService {
  private readonly logger = new Logger(VisitRequestService.name);
  private readonly config: IEnv;
  private tableExists = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly files: FileUploadService,
    configService: ConfigService,
  ) {
    this.config = configService.get<IEnv>('env')!;
  }

  /** The table arrives with a migration the owner starts. Until then everything else keeps working. */
  async ready(): Promise<boolean> {
    if (this.tableExists) return true;
    const [row] = await this.prisma.$queryRaw<{ found: boolean }[]>`SELECT to_regclass('"VisitRequest"') IS NOT NULL AS "found"`;
    this.tableExists = Boolean(row?.found);
    return this.tableExists;
  }

  async create(dto: CreateVisitRequestDto, now: Date = new Date()): Promise<void> {
    if (dto.website) return;
    const phone = internationalPhone(dto.phone);
    if (!phone) throw new BadRequestException('Invalid phone number');
    if (dto.wantedOn && !isAllowedVisitDate(dto.wantedOn, now)) throw new BadRequestException('Invalid date');
    if (!(await this.ready())) throw new ServiceUnavailableException('Visit requests are not ready yet');
    if (!consumeAttempt('visit-request:all', MAX_PER_HOUR, HOUR_MS)) {
      throw new HttpException('Too many requests. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const answers = {
      kind: dto.kind,
      name: dto.name.trim(),
      locale: dto.locale,
      profile: dto.profile,
      wantedOn: dto.wantedOn ? new Date(`${dto.wantedOn}T00:00:00Z`) : undefined,
      moment: dto.moment,
      people: dto.people,
      message: dto.message?.trim() || undefined,
      source: cleanSource(dto.source) ?? undefined,
    };
    // Sent twice, or completed after a first try: one line to answer. A visit and a room are two questions.
    const waiting = await this.prisma.visitRequest.findFirst({
      where: { phone, kind: dto.kind, status: 'NEW', createdAt: { gte: new Date(now.getTime() - DAY_MS) } },
      select: { id: true },
    });
    if (waiting) {
      await this.prisma.visitRequest.update({ where: { id: waiting.id }, data: answers });
      return;
    }
    const request = await this.prisma.visitRequest.create({ data: { ...answers, phone, createdAt: now } });
    // The visitor does not wait for the mail server.
    void this.tellAdmins(request);
  }

  /** How many wait for a first answer (the number beside the menus), and when the newest request arrived (the alert). */
  async waiting(): Promise<{ ready: boolean; waiting: number; newest: string | null }> {
    if (!(await this.ready())) return { ready: false, waiting: 0, newest: null };
    const [waiting, { _max }] = await Promise.all([
      this.prisma.visitRequest.count({ where: { status: 'NEW' } }),
      this.prisma.visitRequest.aggregate({ _max: { createdAt: true } }),
    ]);
    return { ready: true, waiting, newest: _max.createdAt?.toISOString() ?? null };
  }

  /** Every open request, and the closed ones of the last months, oldest first. */
  async list(now: Date = new Date()) {
    if (!(await this.ready())) return { ready: false, requests: [] };
    const requests = await this.prisma.visitRequest.findMany({
      where: {
        OR: [
          { status: { in: ['NEW', 'CONTACTED'] } },
          { createdAt: { gte: new Date(now.getTime() - CLOSED_SHOWN_DAYS * DAY_MS) } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      include: { handledBy: { select: { firstName: true, lastName: true } } },
    });
    const customers = new Map((await this.customers(requests, now)).map((row) => [row.requestId, row]));
    return {
      ready: true,
      requests: requests.map((request) => {
        const customer = customers.get(request.id);
        return {
          id: request.id,
          kind: request.kind,
          status: request.status,
          name: request.name,
          phone: request.phone,
          whatsapp: whatsappNumber(request.phone),
          profile: request.profile,
          wantedOn: dayKey(request.wantedOn),
          moment: request.moment,
          people: request.people,
          message: request.message,
          source: request.source,
          locale: request.locale,
          createdAt: request.createdAt.toISOString(),
          contactedAt: request.contactedAt?.toISOString() ?? null,
          cameAt: request.cameAt?.toISOString() ?? null,
          handledBy: request.handledBy ? `${request.handledBy.firstName} ${request.handledBy.lastName}`.trim() : null,
          client: customer ? { id: customer.clientId, name: `${customer.firstName} ${customer.lastName}`.trim() } : null,
          bought: customer?.count ? { amount: round3(Number(customer.amount)), count: customer.count } : null,
        };
      }),
    };
  }

  async setStatus(id: string, dto: VisitRequestStatusDto, userId: string, now: Date = new Date()) {
    const request = (await this.ready()) ? await this.prisma.visitRequest.findUnique({ where: { id } }) : null;
    if (!request) throw new NotFoundException('Request not found');

    const data: Prisma.VisitRequestUncheckedUpdateInput = { status: dto.status, handledById: userId };
    if (dto.status === 'NEW') Object.assign(data, { handledById: null, contactedAt: null, cameAt: null });
    if (dto.status === 'CONTACTED') Object.assign(data, { contactedAt: request.contactedAt ?? now, cameAt: null });
    if (dto.status === 'LOST') data.cameAt = null;
    if (dto.status === 'CAME') {
      data.cameAt = request.cameAt ?? now;
      const [customer] = await this.customers([request], now);
      if (customer) data.clientId = customer.clientId;
    }
    await this.prisma.visitRequest.update({ where: { id }, data });
    return { status: dto.status };
  }

  /** The customer behind each request (linked, or with the same number) and what they bought since. */
  private async customers(requests: Pick<VisitRequest, 'id'>[], now: Date): Promise<CustomerRow[]> {
    if (!requests.length) return [];
    return this.prisma.$queryRaw<CustomerRow[]>`
      WITH known AS MATERIALIZED ( -- the digits of each number once, not once for each request
        SELECT c."id", c."firstName", c."lastName", c."createdAt",
               regexp_replace(coalesce(c."phone", ''), '\\D', '', 'g') AS "digits"
        FROM "CreditClient" c WHERE c."deletedAt" IS NULL
      ), customer AS (
        SELECT DISTINCT ON (v."id") v."id" AS "requestId", v."createdAt" AS "askedAt",
               known."id" AS "clientId", known."firstName", known."lastName"
        FROM "VisitRequest" v
        JOIN known ON known."id" = v."clientId" OR position(right(v."phone", 8) IN known."digits") > 0
        WHERE v."id" = ANY(${requests.map((request) => request.id)})
        ORDER BY v."id", known."id" IS DISTINCT FROM v."clientId", known."createdAt"
      )
      SELECT c."requestId", c."clientId", c."firstName", c."lastName",
             count(bought."amount")::int AS "count", sum(bought."amount") AS "amount"
      FROM customer c
      LEFT JOIN ${clientPurchases(now)} bought ON bought."clientId" = c."clientId" AND bought."boughtAt" >= c."askedAt"
      GROUP BY c."requestId", c."clientId", c."firstName", c."lastName"`;
  }

  /** A visitor who waits two days goes somewhere else: the admins hear about it at once. Never throws. */
  private async tellAdmins(request: VisitRequest): Promise<void> {
    if (!consumeAttempt('visit-request:mail', MAILS_PER_HOUR, HOUR_MS)) return;
    try {
      const admins = await this.prisma.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE', deletedAt: null },
        select: { email: true },
      });
      if (!admins.length) return;
      const front = this.config.FRONT_URL?.replace(/\/$/, '') || 'http://localhost:3000';
      const day = request.wantedOn?.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
      const what = request.kind === 'ROOM' ? 'Demande de salle' : 'Demande de visite';
      const template = await this.files.renderTemplate(
        {
          what,
          name: request.name,
          phone: request.phone,
          when: [day, request.moment && MOMENT_FR[request.moment]].filter(Boolean).join(', '),
          people: request.people,
          message: request.message,
          source: request.source,
          link: `${front}/fr/settings/visits`,
        },
        'visitRequest.ejs',
      );
      await this.email.sendMail({
        to: admins.map((admin) => admin.email),
        from: this.config.SMTP_SEND,
        subject: `${what} : ${request.name}`.replace(/[\r\n]+/g, ' '),
        template,
        attachments: [this.email.getBiblioSquadLogoAttachment()],
      });
    } catch (error: unknown) {
      this.logger.error('Could not tell the admins about a visit request', error instanceof Error ? error.stack : String(error));
    }
  }
}
