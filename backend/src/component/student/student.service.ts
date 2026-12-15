import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { OpeningCalendarService } from 'src/component/opening-calendar/opening-calendar.service';
import {
  ENotificationType,
  ERole,
  EStatus,
  EStudentPointReason,
  ESubscriptionStatus,
  ESubscriptionUnit,
  Prisma,
} from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { IEnv } from 'src/common/env/env';
import { normalizeEmail } from 'src/common/utils/email.util';
import { formatAuditDate, formatAuditMoney } from 'src/common/utils/audit-format.util';
import { StudentCreditView, toStudentCreditView } from './student-credit';
import {
  friendDisplayName,
  generateReferralCode,
  REFERRAL_MAX_INVITES,
  REFERRAL_REWARD_POINTS,
} from './student-referral';
import {
  ApplyStudentPassDto,
  ChangeStudentPasswordDto,
  CompleteEspaceJoinDto,
  CreateStudentBuvetteOrderDto,
  RedeemStudentRewardDto,
  StudentLeaderboardQueryDto,
  StudentPointsHistoryQueryDto,
  UpdateStudentProfileDto,
} from 'src/dto/student/student.dto';
import {
  addDays,
  buildDocumentLines,
  ESPACE_BUVETTE_NOTE,
  ESPACE_ENTER_NOTE,
  ESPACE_PASS_CLAIM_PREFIX,
  ESPACE_PASS_CLAIM_TTL_MS,
  ESPACE_REWARD_NOTE,
  formatOrderNumber,
  formatSaleNumber,
  formatSubscriptionNumber,
  isLibraryDayPass,
  periodEnd,
  round3,
  toDateOnly,
} from 'src/component/pos/pos.utils';
import { allocateSubscriptionNumber } from 'src/component/pos/subscription-number';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { NotificationService } from '../notification/notification.service';
import { lockClientRow, StudentPointsService } from './student-points.service';
import { tunisDayKey, tunisMonthRange } from './tunis-time';
import {
  classifyTimedDayPass,
  hoursLabelForWindow,
  isMorningOver,
  isNightSupplement,
  isTimedDayPassAvailableNow,
  MORNING_PASS_ENDED,
  passClosesAt,
} from './student-pass-windows';
import { STUDENT_MAX_PENDING_BUVETTE_ORDERS, STUDENT_MAX_QTY_PER_LINE, takeStock } from './student-stock';
import { currentPass, fitsBefore, nextPass, renewalStart } from './student-pass-today';
import { AuthService } from '../auth/auth.service';
import { pointsCostFor, toPoints } from './student-points.rules';

const AVATAR_UPLOAD_TYPE = 'student-avatars';

export { ESPACE_BUVETTE_NOTE, ESPACE_ENTER_NOTE, ESPACE_REWARD_NOTE };

function newPassClaimToken(): { token: string; qrPayload: string; expiresAt: Date } {
  const token = randomBytes(24).toString('hex');
  return {
    token,
    qrPayload: `${ESPACE_PASS_CLAIM_PREFIX}${token}`,
    expiresAt: new Date(Date.now() + ESPACE_PASS_CLAIM_TTL_MS),
  };
}


// Months start at midnight Tunis time, not UTC: purchases between 00:00 and 01:00 on the 1st
// belong to the new month.
function lastInitial(lastName: string): string {
  return lastName.trim().charAt(0).toUpperCase();
}

function startOfMonth(): Date {
  return tunisMonthRange().start;
}

function endOfMonth(): Date {
  return tunisMonthRange().end;
}

const passSelect = {
  id: true,
  number: true,
  status: true,
  productId: true,
  productName: true,
  duration: true,
  unit: true,
  startDate: true,
  endDate: true,
  cardToken: true,
} satisfies Prisma.SubscriptionSelect;

type ActivePass = Prisma.SubscriptionGetPayload<{ select: typeof passSelect }>;

/** Without the morning passes whose hours are over. */
function usable<T extends ActivePass>(passes: T[]): T[] {
  return passes.filter((pass) => !isMorningOver(pass));
}

/** The morning pass that stopped at 15:00 today, if any. */
function endedMorning<T extends ActivePass>(passes: T[]): T | null {
  return passes.find((pass) => isMorningOver(pass)) ?? null;
}

/** A pass that can follow another: one with a set length, longer than a day. */
function isRenewable(duration: number | null, unit: string | null): boolean {
  return Boolean(duration && unit && !isLibraryDayPass(duration, unit));
}

type MonthlyPointsRow = { clientId: string; points: number };

/** "mahmoud@gmail.com" → "ma*****@gmail.com": enough to recognise, not enough to reuse. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at <= 0) return '***';
  const local = email.slice(0, at);
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(3, local.length - visible.length))}${email.slice(at)}`;
}

/** Refuses a day pass when the opening calendar says the place is closed today (Tunis). */
const closedMessage = (note: string | null) => `Biblio Squad est fermé aujourd’hui${note ? ` (${note})` : ''}`;

@Injectable()
export class StudentService {
  private readonly config: IEnv;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pointsService: StudentPointsService,
    private readonly notificationService: NotificationService,
    private readonly fileUploadService: FileUploadService,
    private readonly authService: AuthService,
    configService: ConfigService,
    private readonly openingCalendar: OpeningCalendarService,
  ) {
    this.config = configService.get<IEnv>('env');
  }

  private async resolveClient(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        deletedAt: null,
        role: { in: [ERole.STUDENT, ERole.ADMIN, ERole.USER] },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        imageUrl: true,
        role: true,
        creditClientId: true,
        creditClient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            cin: true,
            pointsBalance: true,
          },
        },
      },
    });
    if (!user) {
      throw new ForbiddenException('Access denied');
    }
    // Staff may open /espace for preview without a linked CreditClient.
    if (!user.creditClient && user.role === ERole.STUDENT) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }
    return user;
  }

  async getJoinInfo(espaceToken: string) {
    const client = await this.prisma.creditClient.findFirst({
      where: { espaceToken, deletedAt: null },
      include: { user: { select: { id: true, status: true, email: true } } },
    });
    if (!client) throw new NotFoundException('Invite not found');

    const status = !client.user
      ? 'needs_profile'
      : client.user.status === EStatus.ACTIVE
        ? 'ready'
        : 'needs_activation';

    // The invite QR is long-lived and can be photographed: show only enough to recognise the
    // account, never the full email or the phone number.
    const email = client.email || client.user?.email || null;
    return {
      firstName: client.firstName,
      lastName: client.lastName,
      email: email ? maskEmail(email) : null,
      phone: null,
      needsEmail: !email,
      status,
    };
  }

  /**
   * Complete profile / activate from the stable client QR.
   * Creates a STUDENT user when missing, sets password, activates immediately.
   */
  async completeJoin(espaceToken: string, dto: CompleteEspaceJoinDto) {
    const client = await this.prisma.creditClient.findFirst({
      where: { espaceToken, deletedAt: null },
      include: { user: true },
    });
    if (!client) throw new NotFoundException('Invite not found');

    // An existing account is never modified from the QR: holding the QR is not proof of owning
    // that account's email, so it must not set its password or address.
    if (client.user?.status === EStatus.ACTIVE) {
      return {
        action: 'login' as const,
        email: maskEmail(client.user.email),
        message: 'Account already active — please sign in',
      };
    }
    if (client.user) {
      return this.sendJoinActivation(client.user.id, client.user.email);
    }

    const emailRaw = dto.email?.trim() || client.email;
    if (!emailRaw) {
      throw new BadRequestException('An email address is required to complete your profile');
    }
    const email = normalizeEmail(emailRaw);
    const phone = dto.phone?.replaceAll(/\s+/g, '') || client.phone || null;
    const passwordHash = await bcrypt.hash(dto.password, 12);

    const emailOwner = await this.prisma.user.findUnique({ where: { email } });
    if (emailOwner) {
      throw new ConflictException('This email is already used by another account');
    }
    if (phone) {
      const phoneTaken = await this.prisma.user.findUnique({ where: { phone } });
      if (phoneTaken) {
        throw new ConflictException('This phone number is already used by another account');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          firstName: client.firstName,
          lastName: client.lastName,
          email,
          phone,
          password: passwordHash,
          status: EStatus.ACTIVE,
          imageUrl: '',
          role: ERole.STUDENT,
          creditClientId: client.id,
        },
      });
      await tx.creditClient.update({
        where: { id: client.id },
        data: {
          ...(client.email ? {} : { email }),
          ...(client.phone || !phone ? {} : { phone }),
        },
      });
    });

    // The person just created this account and chose its password: they get the real login email
    // back so the app can sign them in straight away (the public QR info stays masked).
    return { action: 'activated' as const, email };
  }

  /** "Resend activation email" from the invite QR, for an account that registered but never activated. */
  async resendJoinActivation(espaceToken: string) {
    const client = await this.prisma.creditClient.findFirst({
      where: { espaceToken, deletedAt: null },
      include: { user: { select: { id: true, email: true, status: true } } },
    });
    if (!client) throw new NotFoundException('Invite not found');
    if (!client.user) throw new BadRequestException('No account to activate yet — complete your profile instead');
    if (client.user.status === EStatus.ACTIVE) {
      return { action: 'login' as const, email: maskEmail(client.user.email) };
    }
    return this.sendJoinActivation(client.user.id, client.user.email);
  }

  private async sendJoinActivation(userId: string, email: string) {
    const sent = await this.authService.resendStudentActivation(userId);
    if (!sent) {
      // Disabled by staff (or never self-registered): only reception can re-open it.
      throw new ForbiddenException('This account is not active. Please ask reception.');
    }
    return { action: 'check_email' as const, email: maskEmail(email) };
  }

  async updateProfile(userId: string, dto: UpdateStudentProfileDto) {
    const user = await this.resolveClient(userId);
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();
    const email = normalizeEmail(dto.email);
    const phone = dto.phone?.trim() || null;
    const cin = dto.cin?.trim() || null;

    if (cin && !/^\d{8}$/.test(cin)) {
      throw new BadRequestException('CIN must be exactly 8 digits');
    }

    if (email !== normalizeEmail(user.email)) {
      const taken = await this.prisma.user.findFirst({
        where: { email, deletedAt: null, NOT: { id: userId } },
        select: { id: true },
      });
      if (taken) throw new ConflictException('This email is already used by another account');
    }

    if (phone) {
      const takenPhone = await this.prisma.user.findFirst({
        where: { phone, deletedAt: null, NOT: { id: userId } },
        select: { id: true },
      });
      if (takenPhone) throw new ConflictException('This phone number is already used by another account');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { firstName, lastName, email, phone },
      });
      if (user.creditClient) {
        await tx.creditClient.update({
          where: { id: user.creditClient.id },
          data: {
            firstName,
            lastName,
            email,
            phone,
            cin,
          },
        });
      }
    });

    return this.me(userId);
  }

  async changePassword(userId: string, dto: ChangeStudentPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, password: true },
    });
    if (!user) throw new ForbiddenException('Access denied');

    const ok = await bcrypt.compare(dto.currentPassword, user.password);
    if (!ok) throw new BadRequestException('Current password is incorrect');

    const hashed = await bcrypt.hash(dto.newPassword, 12);
    // Bumping the token version revokes every existing session (tokens are checked against it
    // on each request), so a stolen phone or token stops working once the password changes.
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashed, tokenVersion: { increment: 1 } },
    });

    return { ok: true, signedOut: true };
  }

  async updateAvatar(userId: string, file: Express.Multer.File) {
    await this.resolveClient(userId);
    const relativePath = await this.fileUploadService.upload(AVATAR_UPLOAD_TYPE, file);
    await this.prisma.user.update({
      where: { id: userId },
      data: { imageUrl: relativePath },
    });
    return this.me(userId);
  }

  /**
   * Referral (parrainage): the student's share code (created on first visit), the friends who
   * signed up with it and the points it earned them.
   */
  async myReferral(userId: string) {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      return {
        code: null,
        rewardPoints: REFERRAL_REWARD_POINTS,
        inviteLimit: REFERRAL_MAX_INVITES,
        invitesUsed: 0,
        invitesRemaining: REFERRAL_MAX_INVITES,
        canInvite: true,
        earnedPoints: 0,
        friends: [],
      };
    }
    const clientId = user.creditClient.id;
    const [code, friends, earned] = await Promise.all([
      this.ensureReferralCode(clientId),
      this.prisma.creditClient.findMany({
        where: { referredById: clientId, deletedAt: null },
        orderBy: { referredAt: 'desc' },
        select: { id: true, firstName: true, lastName: true, referredAt: true, referralRewardedAt: true },
      }),
      this.prisma.studentPointLedger.aggregate({
        where: { clientId, reason: EStudentPointReason.REFERRAL },
        _sum: { delta: true },
      }),
    ]);

    const invitesUsed = friends.length;
    const invitesRemaining = Math.max(0, REFERRAL_MAX_INVITES - invitesUsed);

    return {
      code,
      rewardPoints: REFERRAL_REWARD_POINTS,
      inviteLimit: REFERRAL_MAX_INVITES,
      invitesUsed,
      invitesRemaining,
      canInvite: invitesRemaining > 0,
      earnedPoints: toPoints(earned._sum.delta ?? 0),
      friends: friends.map((friend) => ({
        id: friend.id,
        name: friendDisplayName(friend.firstName, friend.lastName),
        joinedAt: friend.referredAt,
        rewardedAt: friend.referralRewardedAt,
      })),
    };
  }

  /** Gives the client a share code once; a clash with another code just draws a new one. */
  private async ensureReferralCode(clientId: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const current = await this.prisma.creditClient.findUniqueOrThrow({
        where: { id: clientId },
        select: { referralCode: true },
      });
      if (current.referralCode) return current.referralCode;
      try {
        await this.prisma.creditClient.updateMany({
          where: { id: clientId, referralCode: null },
          data: { referralCode: generateReferralCode() },
        });
      } catch (error: unknown) {
        // P2002: the drawn code already belongs to someone else — draw again.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      }
    }
    throw new ConflictException('Could not create a referral code, try again');
  }

  /** The student's own credit (what they owe), read-only. Staff previews without a client see none. */
  async myCredit(userId: string): Promise<StudentCreditView> {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) return toStudentCreditView([]);
    const credits = await this.prisma.credit.findMany({
      where: { clientId: user.creditClient.id, deletedAt: null },
      select: {
        id: true,
        date: true,
        amount: true,
        description: true,
        quantity: true,
        product: { select: { name: true } },
        payments: {
          where: { deletedAt: null },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          select: { id: true, date: true, amount: true },
        },
      },
    });
    return toStudentCreditView(credits);
  }

  /** Only who they are, for what does not need their pass and points. Null for staff without a client. */
  async clientOf(userId: string): Promise<{ id: string; name: string } | null> {
    const { creditClient: client, ...user } = await this.resolveClient(userId);
    if (!client) return null;
    return { id: client.id, name: `${client.firstName || user.firstName} ${client.lastName || user.lastName}`.trim() };
  }

  async me(userId: string) {
    const [user, programStartedAt] = await Promise.all([
      this.resolveClient(userId),
      this.pointsService.getProgramStartedAt(),
    ]);

    // Staff preview: no linked client — return an empty shell so /espace UI can load.
    if (!user.creditClient) {
      return {
        profile: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          imageUrl: user.imageUrl || null,
          clientId: '',
          cin: null as string | null,
        },
        points: { balance: 0, monthlyRank: null as number | null, monthlyPoints: 0 },
        subscription: null,
        nextPass: null,
        morningEnded: false,
        canRenew: false,
        programStartedAt,
        preview: true,
      };
    }

    const client = user.creditClient;
    const monthStart = startOfMonth();
    const monthEnd = endOfMonth();
    const rankingFrom = programStartedAt > monthStart ? programStartedAt : monthStart;

    // End dates are stored as calendar days (UTC midnight); compare with today's Tunis date in the
    // same form, not the server's local midnight.
    const today = toDateOnly(tunisDayKey());
    const [active, pointsRanking] = await Promise.all([
      this.activePasses(client.id),
      this.monthlyPurchasePoints(rankingFrom, monthEnd),
    ]);
    const live = usable(active);
    const current = currentPass(live, today);
    const next = nextPass(live, today);
    // No pass today: show the last one they had, never one that has not started.
    const subscription =
      current ??
      (await this.prisma.subscription.findFirst({
        where: {
          clientId: client.id,
          deletedAt: null,
          status: { in: [ESubscriptionStatus.ACTIVE, ESubscriptionStatus.CANCELLED] },
          startDate: { lte: today },
        },
        orderBy: [{ endDate: 'desc' }, { createdAt: 'desc' }],
        select: passSelect,
      }));

    const myMonthlyPoints = pointsRanking.find((r) => r.clientId === client.id)?.points ?? 0;
    const rank =
      myMonthlyPoints > 0
        ? pointsRanking.findIndex((r) => r.clientId === client.id) + 1
        : null;

    const frontUrl = this.config.FRONT_URL?.replace(/\/$/, '') || '';
    const cardUrl = subscription?.cardToken
      ? `${frontUrl}/api/public/subscription-cards/${subscription.cardToken}`
      : null;
    const isActive = Boolean(current);
    const isExpired = Boolean(subscription && !current);

    // CreditClient is the source of truth (same data as caisse → Clients).
    const profileFirstName = client.firstName || user.firstName;
    const profileLastName = client.lastName || user.lastName;
    const profileEmail = client.email || user.email;
    const profilePhone = client.phone || user.phone;

    // Heal a User row that drifted from the linked client (e.g. old self-register claim).
    // Email stays the login identity on User; name/phone follow the caisse client.
    if (
      user.firstName !== profileFirstName ||
      user.lastName !== profileLastName ||
      (user.phone ?? null) !== (profilePhone ?? null)
    ) {
      void this.prisma.user
        .update({
          where: { id: user.id },
          data: {
            firstName: profileFirstName,
            lastName: profileLastName,
            phone: profilePhone,
          },
        })
        .catch(() => undefined);
    }

    return {
      profile: {
        id: user.id,
        firstName: profileFirstName,
        lastName: profileLastName,
        email: profileEmail,
        phone: profilePhone,
        imageUrl: user.imageUrl || null,
        clientId: client.id,
        cin: client.cin,
      },
      points: {
        balance: toPoints(client.pointsBalance),
        monthlyRank: rank,
        monthlyPoints: myMonthlyPoints,
      },
      subscription: subscription
        ? {
            id: subscription.id,
            number: subscription.number,
            productId: subscription.productId,
            status: subscription.status,
            isActive,
            isExpired,
            productName: subscription.productName,
            duration: subscription.duration,
            unit: subscription.unit,
            startDate: subscription.startDate,
            endDate: subscription.endDate,
            /** The exact end, when it comes before midnight: a Demi-journée (JOUR) stops at 15:00. */
            closesAt: passClosesAt(subscription)?.toISOString() ?? null,
            cardToken: subscription.cardToken,
            cardUrl,
          }
        : null,
      /** Paid, waiting for the current pass to end. */
      nextPass: next
        ? {
            productName: next.productName,
            duration: next.duration,
            unit: next.unit,
            startDate: next.startDate,
            endDate: next.endDate,
          }
        : null,
      /** Their Demi-journée (JOUR) stopped at 15:00 and nothing else runs: a supplement is needed to stay. */
      morningEnded: !current && Boolean(endedMorning(active)),
      canRenew: Boolean(current && renewalStart(current, next, today)),
      programStartedAt,
      preview: false,
    };
  }

  private passesWhere(): Prisma.PosProductWhereInput {
    return {
      deletedAt: null,
      availableInPos: true,
      visibleToClients: true,
      NOT: { name: { startsWith: 'Pack', mode: 'insensitive' } },
      OR: [
        {
          subscriptionDuration: { not: null },
          subscriptionUnit: { not: null },
        },
        {
          name: { startsWith: 'Abonnement', mode: 'insensitive' },
        },
      ],
    };
  }

  /**
   * Membership / pass products for the student espace.
   * Only products visible on the till (`availableInPos: true`) — the admin
   * "Hidden from POS" badge must not appear here.
   * Includes formal subscription periods and day passes named "Abonnement…".
   */
  async listPasses() {
    const products = await this.prisma.posProduct.findMany({
      where: this.passesWhere(),
      orderBy: [{ price: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        price: true,
        imageUrl: true,
        subscriptionDuration: true,
        subscriptionUnit: true,
      },
    });

    const now = new Date();
    return products
      .map((product) => {
        const window = classifyTimedDayPass(
          product.name,
          product.subscriptionDuration,
          product.subscriptionUnit,
        );
        return {
          id: product.id,
          name: product.name,
          price: Number(product.price),
          imageUrl: product.imageUrl,
          duration: product.subscriptionDuration,
          unit: product.subscriptionUnit,
          hours: window ? hoursLabelForWindow(window) : null,
          window,
        };
      })
      // The supplement is only for who already has a morning pass: see nightSupplement().
      .filter((pass) => !isNightSupplement(pass.name) && (!pass.window || isTimedDayPassAvailableNow(pass.window, now)))
      .map(({ window: _window, ...pass }) => pass);
  }

  /**
   * From 15:00, for a student whose only pass today is a Demi-journée (JOUR): the product that lets
   * them stay until midnight, and whether they already paid it.
   */
  private async nightSupplement(clientId: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const none = { paid: false, product: null };
    if (!isTimedDayPassAvailableNow('supplement')) return none;
    const today = toDateOnly(tunisDayKey());
    const todays = (await this.activePasses(clientId, db)).filter((pass) => pass.startDate <= today);
    if (todays.some((pass) => isNightSupplement(pass.productName))) return { paid: true, product: null };
    const onlyMorning = todays.every(
      (pass) => classifyTimedDayPass(pass.productName, pass.duration, pass.unit) === 'jour',
    );
    if (!todays.length || !onlyMorning) return none;

    const products = await db.posProduct.findMany({
      where: {
        deletedAt: null,
        availableInPos: true,
        visibleToClients: true,
        name: { contains: 'nuit', mode: 'insensitive' },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        price: true,
        imageUrl: true,
        subscriptionDuration: true,
        subscriptionUnit: true,
      },
    });
    return { paid: false, product: products.find((product) => isNightSupplement(product.name)) ?? null };
  }

  private async ensureOpenToday() {
    const today = await this.openingCalendar.closedOn(tunisDayKey());
    if (today.closed) throw new BadRequestException(closedMessage(today.note));
  }

  private ensurePassInHours(name: string, duration: number | null | undefined, unit: string | null | undefined) {
    const window = classifyTimedDayPass(name, duration, unit);
    if (window && !isTimedDayPassAvailableNow(window)) {
      throw new BadRequestException(
        `This pass is only available ${hoursLabelForWindow(window)} (Tunis time)`,
      );
    }
  }

  /** Today's enter or reward pass (DRAFT/ACTIVE), Tunis calendar day. */
  private async findTodayEspaceApplication(clientId: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const todayKey = tunisDayKey();
    const recent = await db.subscription.findMany({
      where: {
        clientId,
        deletedAt: null,
        note: { in: [ESPACE_ENTER_NOTE, ESPACE_REWARD_NOTE] },
        status: { in: [ESubscriptionStatus.DRAFT, ESubscriptionStatus.ACTIVE] },
        createdAt: { gte: new Date(Date.now() - 48 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        number: true,
        status: true,
        productName: true,
        duration: true,
        unit: true,
        total: true,
        amountPaid: true,
        startDate: true,
        endDate: true,
        createdAt: true,
        claimToken: true,
        claimTokenExpiresAt: true,
        claimTokenUsedAt: true,
        note: true,
      },
    });
    // A morning request the till never scanned is void from 15:00: it must not block the night pass.
    const isVoid = (row: (typeof recent)[number]) =>
      row.note === ESPACE_ENTER_NOTE &&
      row.status === ESubscriptionStatus.DRAFT &&
      !row.claimTokenUsedAt &&
      isMorningOver(row);
    return recent.find((row) => tunisDayKey(row.createdAt) === todayKey && !isVoid(row)) ?? null;
  }

  /**
   * Ensures a pending ESPACE_ENTER draft still has a live QR token for the student screen
   * (rotates when missing or expired, never after a successful till scan).
   */
  private async ensureLiveClaimQr(
    application: NonNullable<Awaited<ReturnType<StudentService['findTodayEspaceApplication']>>>,
  ): Promise<{ qrPayload: string; expiresAt: string } | null> {
    if (application.note !== ESPACE_ENTER_NOTE) return null;
    if (application.status !== ESubscriptionStatus.DRAFT) return null;
    if (application.claimTokenUsedAt) return null;

    const now = Date.now();
    const stillValid =
      application.claimToken &&
      application.claimTokenExpiresAt &&
      application.claimTokenExpiresAt.getTime() > now;

    if (stillValid && application.claimToken && application.claimTokenExpiresAt) {
      return {
        qrPayload: `${ESPACE_PASS_CLAIM_PREFIX}${application.claimToken}`,
        expiresAt: application.claimTokenExpiresAt.toISOString(),
      };
    }

    const fresh = newPassClaimToken();
    // Scanned or cancelled a moment ago: no new code for it.
    const renewed = await this.prisma.subscription.updateMany({
      where: { id: application.id, claimTokenUsedAt: null },
      data: { claimToken: fresh.token, claimTokenExpiresAt: fresh.expiresAt },
    });
    if (renewed.count !== 1) return null;
    return { qrPayload: fresh.qrPayload, expiresAt: fresh.expiresAt.toISOString() };
  }

  /**
   * Paid passes for today and later, by date. A morning pass is still among them after 15:00:
   * `usable()` leaves it out.
   */
  private async activePasses(clientId: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    return db.subscription.findMany({
      where: {
        clientId,
        deletedAt: null,
        status: ESubscriptionStatus.ACTIVE,
        endDate: { gte: toDateOnly(tunisDayKey()) },
      },
      select: passSelect,
    });
  }

  /**
   * When a pass asked for now would start: today, or the day after the current pass when it can be
   * renewed. Refuses when the student already has what they need.
   */
  private async planPass(clientId: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const today = toDateOnly(tunisDayKey());
    const active = await this.activePasses(clientId, db);
    const live = usable(active);
    const current = currentPass(live, today);
    const next = nextPass(live, today);
    if (!current && endedMorning(active)) throw new ConflictException(MORNING_PASS_ENDED);
    if (!current) return { startDate: today, isRenewal: false, next };
    const startDate = renewalStart(current, next, today);
    if (!startDate) {
      throw new ConflictException(
        next ? 'Your next pass is already paid' : 'You already have an active membership',
      );
    }
    return { startDate, isRenewal: true, next };
  }

  /** Same shape as planPass: the supplement is for today, on top of the morning pass. */
  private async planNight(clientId: string, productId: string, db: Prisma.TransactionClient) {
    const { product } = await this.nightSupplement(clientId, db);
    if (product?.id !== productId) throw new ConflictException('Your pass changed meanwhile: try again');
    return { startDate: toDateOnly(tunisDayKey()), isRenewal: true, next: null };
  }

  /**
   * Today's request that blocks another one. With a pass already, only a renewal or a night
   * supplement still to pay does.
   */
  private async findBlockingRequest(
    clientId: string,
    isRenewal: boolean,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const request = await this.findTodayEspaceApplication(clientId, db);
    if (!request || !isRenewal) return request;
    const today = toDateOnly(tunisDayKey());
    const pending = request.startDate > today || isNightSupplement(request.productName);
    return request.status === ESubscriptionStatus.DRAFT && pending ? request : null;
  }

  private assertFitsBefore(
    next: { startDate: Date; endDate: Date; duration: number; unit: string } | null,
    startDate: Date,
    duration: number,
    unit: ESubscriptionUnit,
  ) {
    if (next && !fitsBefore(next, startDate, duration, unit)) {
      throw new ConflictException(
        `Your next pass starts on ${formatAuditDate(next.startDate)}: choose one that ends before`,
      );
    }
  }

  /**
   * Monthly leaderboard metric: till purchase points this period, plus till refunds and
   * admin balance edits (so removing points in Espace étudiant also lowers the classement).
   */
  private async monthlyPurchasePoints(from: Date, to: Date, take?: number): Promise<MonthlyPointsRow[]> {
    const [purchases, adjustments] = await Promise.all([
      this.prisma.studentPointLedger.groupBy({
        by: ['clientId'],
        where: {
          reason: EStudentPointReason.POS_PURCHASE,
          createdAt: { gte: from, lt: to },
          delta: { gt: 0 },
        },
        _sum: { delta: true },
      }),
      this.prisma.studentPointLedger.groupBy({
        by: ['clientId'],
        where: {
          reason: EStudentPointReason.ADJUSTMENT,
          refType: { in: ['PosRefund', 'AdminAdjustment'] },
          createdAt: { gte: from, lt: to },
        },
        _sum: { delta: true },
      }),
    ]);
    const net = new Map<string, number>();
    for (const row of purchases) net.set(row.clientId, toPoints(row._sum.delta));
    for (const row of adjustments) {
      net.set(row.clientId, round3((net.get(row.clientId) ?? 0) + toPoints(row._sum.delta)));
    }
    const ranked = [...net.entries()]
      .map(([clientId, points]) => ({ clientId, points: round3(points) }))
      .filter((row) => row.points > 0)
      .sort((a, b) => b.points - a.points);
    return take ? ranked.slice(0, take) : ranked;
  }

  /**
   * Attendance days this period: each calendar day covered by an ACTIVE pass,
   * from startDate through min(endDate, today), clipped to the ranking window.
   * A 7-day pass therefore counts day 1 today, day 2 tomorrow, … up to 7.
   */
  private async monthlyStudyDays(
    from: Date,
    to: Date,
    take?: number,
  ): Promise<{ clientId: string; days: number }[]> {
    // Pass dates are calendar days: convert the window's instants through the Tunis date, not UTC.
    const periodStart = toDateOnly(tunisDayKey(from));
    const periodEndExclusive = toDateOnly(tunisDayKey(to));
    const today = toDateOnly(tunisDayKey());

    const passes = await this.prisma.subscription.findMany({
      where: {
        deletedAt: null,
        status: ESubscriptionStatus.ACTIVE,
        startDate: { lt: periodEndExclusive },
        endDate: { gte: periodStart },
      },
      select: {
        clientId: true,
        startDate: true,
        endDate: true,
      },
    });

    const lastPeriodDay = addDays(periodEndExclusive, -1);
    const daysByClient = new Map<string, Set<string>>();
    for (const row of passes) {
      const start = toDateOnly(row.startDate);
      const end = toDateOnly(row.endDate);
      const fromDay = start.getTime() > periodStart.getTime() ? start : periodStart;
      let toDayInclusive = end;
      if (today.getTime() < toDayInclusive.getTime()) toDayInclusive = today;
      if (lastPeriodDay.getTime() < toDayInclusive.getTime()) toDayInclusive = lastPeriodDay;
      if (fromDay.getTime() > toDayInclusive.getTime()) continue;

      const set = daysByClient.get(row.clientId) ?? new Set<string>();
      for (let cursor = new Date(fromDay); cursor.getTime() <= toDayInclusive.getTime(); cursor = addDays(cursor, 1)) {
        set.add(cursor.toISOString().slice(0, 10));
      }
      daysByClient.set(row.clientId, set);
    }

    const ranked = [...daysByClient.entries()]
      .map(([clientId, days]) => ({ clientId, days: days.size }))
      .sort((a, b) => b.days - a.days);
    return take ? ranked.slice(0, take) : ranked;
  }

  /** Landing state for the reception QR (/espace/enter). */
  async enter(userId: string) {
    const me = await this.me(userId);
    if (me.preview || !me.profile.clientId) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }

    const activeSubscription = me.subscription?.isActive ? me.subscription : null;
    const [todayApplication, closed, night] = await Promise.all([
      this.findBlockingRequest(me.profile.clientId, Boolean(activeSubscription) || me.morningEnded),
      this.openingCalendar.closedOn(tunisDayKey()),
      this.nightSupplement(me.profile.clientId),
    ]);
    const claimQr = todayApplication ? await this.ensureLiveClaimQr(todayApplication) : null;
    const closedToday = closed.closed ? { note: closed.note } : null;
    const canApply =
      (!activeSubscription || me.canRenew) && !me.morningEnded && !todayApplication && !closedToday;
    const nightOffer = !todayApplication && !closedToday ? night.product : null;
    const passes = canApply ? await this.passesFor(activeSubscription, me.nextPass) : [];

    return {
      profile: {
        firstName: me.profile.firstName,
        lastName: me.profile.lastName,
        clientId: me.profile.clientId,
      },
      subscription: activeSubscription,
      morningEnded: me.morningEnded,
      nextPass: me.nextPass,
      /** Set when the pass asked for now would follow the current one. */
      renewal:
        activeSubscription && me.canRenew
          ? { startDate: addDays(activeSubscription.endDate, 1), productId: activeSubscription.productId }
          : null,
      todayApplication: todayApplication
        ? {
            id: todayApplication.id,
            number: todayApplication.number,
            status: todayApplication.status,
            productName: todayApplication.productName,
            total: Number(todayApplication.total),
            amountPaid: Number(todayApplication.amountPaid),
            startDate: todayApplication.startDate,
            endDate: todayApplication.endDate,
            isNightSupplement: isNightSupplement(todayApplication.productName),
            claimTokenUsed: Boolean(todayApplication.claimTokenUsedAt),
            claimQrPayload: claimQr?.qrPayload ?? null,
            claimExpiresAt: claimQr?.expiresAt ?? null,
          }
        : null,
      canApply,
      passes,
      /** Staying after 15:00 with a Demi-journée (JOUR): what to ask for, or that it is paid. */
      nightSupplement: {
        paid: night.paid,
        pass: nightOffer
          ? {
              id: nightOffer.id,
              name: nightOffer.name,
              price: Number(nightOffer.price),
              imageUrl: nightOffer.imageUrl,
              duration: nightOffer.subscriptionDuration,
              unit: nightOffer.subscriptionUnit,
              hours: hoursLabelForWindow('supplement'),
            }
          : null,
      },
      closedToday,
    };
  }

  /**
   * The passes that make sense now. To follow the current pass: the longer ones (a day pass is sold
   * for today's hours). Before a paid one to come: those that end in time.
   */
  private async passesFor(
    current: { endDate: Date } | null,
    next: { startDate: Date; endDate: Date; duration: number; unit: string } | null,
  ) {
    const passes = await this.listPasses();
    const today = toDateOnly(tunisDayKey());
    return passes.filter((pass) =>
      current
        ? isRenewable(pass.duration, pass.unit)
        : fitsBefore(next, today, pass.duration ?? 1, pass.unit ?? ESubscriptionUnit.DAY),
    );
  }

  /**
   * Create an unpaid DRAFT subscription + one-time QR for the till.
   * The draft stays hidden from the payable picker until staff scans the QR.
   */
  async applyPass(userId: string, dto: ApplyStudentPassDto) {
    await this.ensureOpenToday();
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }
    const clientId = user.creditClient.id;

    const night = (await this.nightSupplement(clientId)).product;
    const isNight = night?.id === dto.productId;
    const isRenewal = isNight || (await this.planPass(clientId)).isRenewal;
    const product = isNight
      ? night
      : await this.prisma.posProduct.findFirst({
          where: { AND: [{ id: dto.productId }, this.passesWhere()] },
        });
    if (!product || (!isNight && isRenewal && !isRenewable(product.subscriptionDuration, product.subscriptionUnit))) {
      throw new BadRequestException('This pass is not available');
    }
    this.ensurePassInHours(product.name, product.subscriptionDuration, product.subscriptionUnit);

    const duration = isNight ? 1 : (product.subscriptionDuration ?? 1);
    const unit = (isNight ? ESubscriptionUnit.DAY : (product.subscriptionUnit ?? ESubscriptionUnit.DAY)) as ESubscriptionUnit;
    const unitPrice = Number(product.price);
    const total = round3(unitPrice);
    const claim = newPassClaimToken();

    const subscription = await this.prisma.$transaction(async (tx) => {
      // One request at a time per student: a double tap must not create two.
      await lockClientRow(tx, clientId);
      const plan = isNight ? await this.planNight(clientId, product.id, tx) : await this.planPass(clientId, tx);
      if (plan.isRenewal !== isRenewal) throw new ConflictException('Your pass changed meanwhile: try again');
      if (await this.findBlockingRequest(clientId, isRenewal, tx)) {
        throw new ConflictException('You already applied for a pass today (00:00–00:00)');
      }
      this.assertFitsBefore(plan.next, plan.startDate, duration, unit);
      const number = await allocateSubscriptionNumber(tx, duration, unit);

      return tx.subscription.create({
        data: {
          ...(number !== undefined && { number }),
          status: ESubscriptionStatus.DRAFT,
          clientId,
          productId: product.id,
          productName: product.name,
          duration,
          unit,
          startDate: plan.startDate,
          endDate: periodEnd(plan.startDate, duration, unit),
          unitPrice,
          discountType: 'PERCENT',
          discountPct: 0,
          discountAmount: 0,
          taxRate: 0,
          subtotal: total,
          taxAmount: 0,
          total,
          amountPaid: 0,
          note: ESPACE_ENTER_NOTE,
          createdById: userId,
          activatedAt: null,
          claimToken: claim.token,
          claimTokenExpiresAt: claim.expiresAt,
          claimTokenUsedAt: null,
        },
        select: {
          id: true,
          number: true,
          status: true,
          productName: true,
          total: true,
          startDate: true,
          endDate: true,
        },
      });
    });

    return {
      subscriptionId: subscription.id,
      number: subscription.number,
      status: subscription.status,
      productName: subscription.productName,
      total,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      claimQrPayload: claim.qrPayload,
      claimExpiresAt: claim.expiresAt.toISOString(),
    };
  }

  /**
   * The student changed their mind before the till scanned the QR: the request is erased (nothing was
   * paid and staff never saw it), so another pass can be asked for at once.
   */
  async cancelPassRequest(userId: string, id: string) {
    const client = await this.clientOf(userId);
    if (!client) throw new ForbiddenException('Student profile is not linked to a client');
    // One statement: a scan at the same moment wins or finds nothing, never half of each.
    const { count } = await this.prisma.subscription.deleteMany({
      where: {
        id,
        clientId: client.id,
        note: ESPACE_ENTER_NOTE,
        status: ESubscriptionStatus.DRAFT,
        claimTokenUsedAt: null,
        amountPaid: 0,
        deletedAt: null,
      },
    });
    if (count !== 1) throw new ConflictException('This request can no longer be cancelled');
    return { id };
  }

  async subscriptionCard(userId: string) {
    const data = await this.me(userId);
    if (!data.subscription?.cardToken) {
      throw new NotFoundException('No membership card available');
    }
    return {
      cardToken: data.subscription.cardToken,
      cardUrl: data.subscription.cardUrl,
      status: data.subscription.status,
      productName: data.subscription.productName,
      endDate: data.subscription.endDate,
    };
  }

  /** Same visibility rules as the public café menu (no memberships / out-of-stock). */
  private buvetteProductsWhere(): Prisma.PosProductWhereInput {
    return {
      deletedAt: null,
      availableInPos: true,
      visibleToClients: true,
      subscriptionDuration: null,
      OR: [
        { categoryId: null },
        { category: { is: { deletedAt: null, showOnMenu: true } } },
        { category: { is: { deletedAt: { not: null } } } },
      ],
      NOT: { type: 'STOCKABLE', stockQty: { lte: 0 } },
    };
  }

  /** Buvette catalog for student espace (+ unpaid pending orders), grouped like /menu. */
  async getBuvette(userId: string) {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }

    const [categories, products, pendingOrders] = await Promise.all([
      this.prisma.posCategory.findMany({
        where: { deletedAt: null, showOnMenu: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, imageUrl: true },
      }),
      this.prisma.posProduct.findMany({
        where: this.buvetteProductsWhere(),
        orderBy: [{ name: 'asc' }],
        select: { id: true, name: true, price: true, imageUrl: true, categoryId: true },
      }),
      this.listPendingBuvetteOrders(user.creditClient.id),
    ]);

    const toItem = (product: (typeof products)[number]) => ({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      imageUrl: product.imageUrl,
    });

    const sections = categories
      .map((category) => ({
        ...category,
        products: products.filter((product) => product.categoryId === category.id).map(toItem),
      }))
      .filter((section) => section.products.length > 0);

    const knownCategoryIds = new Set(categories.map((category) => category.id));
    const uncategorized = products
      .filter((product) => !product.categoryId || !knownCategoryIds.has(product.categoryId))
      .map(toItem);
    if (uncategorized.length > 0) {
      sections.push({ id: 'other', name: null, imageUrl: null, products: uncategorized });
    }

    return {
      categories: sections,
      pendingOrders,
    };
  }

  private async listPendingBuvetteOrders(clientId: string) {
    const orders = await this.prisma.saleOrder.findMany({
      where: {
        clientId,
        deletedAt: null,
        note: ESPACE_BUVETTE_NOTE,
        status: 'CONFIRMED',
        amountPaid: { lt: this.prisma.saleOrder.fields.total },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        number: true,
        status: true,
        total: true,
        amountPaid: true,
        readyAt: true,
        createdAt: true,
        lines: {
          orderBy: { sortOrder: 'asc' },
          select: {
            productName: true,
            quantity: true,
            total: true,
          },
        },
      },
    });

    return orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      total: Number(order.total),
      amountPaid: Number(order.amountPaid),
      readyAt: order.readyAt,
      createdAt: order.createdAt,
      lines: order.lines.map((line) => ({
        productName: line.productName,
        quantity: Number(line.quantity),
        total: Number(line.total),
      })),
    }));
  }

  /** Create a confirmed unpaid sale order for till payment. */
  async createBuvetteOrder(userId: string, dto: CreateStudentBuvetteOrderDto) {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }
    const clientId = user.creditClient.id;

    const qtyByProduct = new Map<string, number>();
    for (const line of dto.lines) {
      qtyByProduct.set(line.productId, round3((qtyByProduct.get(line.productId) ?? 0) + line.quantity));
    }
    // The per-line limit also applies after merging repeated lines for the same product.
    if ([...qtyByProduct.values()].some((quantity) => quantity > STUDENT_MAX_QTY_PER_LINE)) {
      throw new BadRequestException(`At most ${STUDENT_MAX_QTY_PER_LINE} of each item per order`);
    }
    const productIds = [...qtyByProduct.keys()];

    const products = await this.prisma.posProduct.findMany({
      where: { AND: [{ id: { in: productIds } }, this.buvetteProductsWhere()] },
      select: {
        id: true,
        name: true,
        price: true,
        taxRate: true,
        type: true,
        stockQty: true,
      },
    });
    if (products.length !== productIds.length) {
      throw new BadRequestException('Some products are unavailable');
    }

    for (const product of products) {
      const quantity = qtyByProduct.get(product.id)!;
      if (product.type === 'STOCKABLE' && Number(product.stockQty) + 1e-9 < quantity) {
        throw new BadRequestException(`Insufficient stock for ${product.name}`);
      }
    }

    const productById = new Map(products.map((p) => [p.id, p]));
    const { lines, untaxed, taxTotal, total } = buildDocumentLines(
      productIds.map((productId) => {
        const product = productById.get(productId)!;
        return {
          productId: product.id,
          productName: product.name,
          quantity: qtyByProduct.get(productId)!,
          unitPrice: Number(product.price),
          discountPct: 0,
          taxRate: Number(product.taxRate),
        };
      }),
    );

    const order = await this.prisma.$transaction(async (tx) => {
      // Unpaid orders hold stock until someone pays or staff cancel, so cap how many can wait.
      await lockClientRow(tx, clientId);
      const pending = await tx.saleOrder.count({
        where: {
          clientId,
          deletedAt: null,
          note: ESPACE_BUVETTE_NOTE,
          status: 'CONFIRMED',
          amountPaid: { lt: this.prisma.saleOrder.fields.total },
        },
      });
      if (pending >= STUDENT_MAX_PENDING_BUVETTE_ORDERS) {
        throw new ConflictException(
          `You already have ${pending} orders waiting at the snack bar. Pay or collect them first.`,
        );
      }

      const created = await tx.saleOrder.create({
        data: {
          clientId,
          salespersonId: userId,
          note: ESPACE_BUVETTE_NOTE,
          untaxed,
          taxTotal,
          total,
          amountPaid: 0,
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          lines: { create: lines },
        },
        select: {
          id: true,
          number: true,
          status: true,
          total: true,
          amountPaid: true,
          lines: {
            orderBy: { sortOrder: 'asc' },
            select: {
              productId: true,
              productName: true,
              quantity: true,
              total: true,
            },
          },
        },
      });

      for (const line of created.lines) {
        if (!line.productId) continue;
        await takeStock(tx, productById.get(line.productId)!, Number(line.quantity));
      }

      return created;
    });

    const clientName = `${user.creditClient.firstName} ${user.creditClient.lastName}`.trim();
    const orderTotal = Number(order.total);
    const itemCount = order.lines.reduce((sum, line) => sum + Number(line.quantity), 0);
    await this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_BUVETTE_ORDER,
      title: `Commande buvette — ${clientName}`,
      body: `${formatSaleNumber(order.number)} · ${itemCount} article(s) · ${formatAuditMoney(orderTotal)}`,
      data: {
        saleOrderId: order.id,
        number: order.number,
        clientId,
        clientName,
        total: orderTotal,
        itemCount,
      },
    });

    return {
      orderId: order.id,
      number: order.number,
      status: order.status,
      total: orderTotal,
      amountPaid: Number(order.amountPaid),
      lines: order.lines.map((line) => ({
        productId: line.productId,
        productName: line.productName,
        quantity: Number(line.quantity),
        total: Number(line.total),
      })),
    };
  }

  /** Redeem catalog: passes + buvette products, priced in points at 1 pt = 0.25 DT. */
  async getRewards(userId: string) {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }
    const clientId = user.creditClient.id;

    const [active, request, categories, products] = await Promise.all([
      this.activePasses(clientId),
      this.findTodayEspaceApplication(clientId),
      this.prisma.posCategory.findMany({
        where: { deletedAt: null, showOnMenu: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, imageUrl: true },
      }),
      this.prisma.posProduct.findMany({
        where: this.buvetteProductsWhere(),
        orderBy: [{ name: 'asc' }],
        select: { id: true, name: true, price: true, imageUrl: true, categoryId: true },
      }),
    ]);

    const today = toDateOnly(tunisDayKey());
    const live = usable(active);
    const activeMembership = currentPass(live, today);
    // Their morning pass was the pass of the day, even once it is over.
    const todayPass = request ?? endedMorning(active);
    const canRedeemPass = !activeMembership && !todayPass;
    const passes = canRedeemPass ? await this.passesFor(null, nextPass(live, today)) : [];
    const existingPass = activeMembership
      ? {
          productName: activeMembership.productName,
          status: activeMembership.status,
          endDate: activeMembership.endDate,
        }
      : todayPass
        ? {
            productName: todayPass.productName,
            status: todayPass.status,
            endDate: todayPass.endDate,
          }
        : null;
    const passBlockReason = activeMembership ? 'active' : todayPass ? 'pending_today' : null;

    const toItem = (product: (typeof products)[number]) => {
      const price = Number(product.price);
      return {
        id: product.id,
        name: product.name,
        price,
        imageUrl: product.imageUrl,
        pointsCost: pointsCostFor(price),
      };
    };

    const sections = categories
      .map((category) => ({
        ...category,
        products: products.filter((product) => product.categoryId === category.id).map(toItem),
      }))
      .filter((section) => section.products.length > 0);

    const knownCategoryIds = new Set(categories.map((category) => category.id));
    const uncategorized = products
      .filter((product) => !product.categoryId || !knownCategoryIds.has(product.categoryId))
      .map(toItem);
    if (uncategorized.length > 0) {
      sections.push({ id: 'other', name: null, imageUrl: null, products: uncategorized });
    }

    return {
      pointsBalance: toPoints(user.creditClient.pointsBalance),
      canRedeemPass,
      passBlockReason,
      existingPass,
      passes: passes.map((pass) => ({
        ...pass,
        pointsCost: pointsCostFor(pass.price),
      })),
      categories: sections,
    };
  }

  /** Spend points → paid-by-points till document (pass DRAFT or buvette CONFIRMED). */
  async redeemReward(userId: string, dto: RedeemStudentRewardDto) {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      throw new ForbiddenException('Student profile is not linked to a client');
    }
    const clientId = user.creditClient.id;
    const clientName = `${user.creditClient.firstName} ${user.creditClient.lastName}`.trim();
    const quantity = dto.kind === 'buvette' ? round3(dto.quantity ?? 1) : 1;

    if (dto.kind === 'pass') {
      await this.ensureOpenToday();
      const startDate = toDateOnly(tunisDayKey());
      const active = await this.activePasses(clientId);
      if (currentPass(usable(active), startDate)) {
        throw new ConflictException('You already have an active membership');
      }
      if (endedMorning(active)) throw new ConflictException(MORNING_PASS_ENDED);
      const todayPass = await this.findTodayEspaceApplication(clientId);
      if (todayPass) {
        throw new ConflictException('You already have a pass for today');
      }

      const product = await this.prisma.posProduct.findFirst({
        where: { AND: [{ id: dto.productId }, this.passesWhere()] },
      });
      if (!product) {
        throw new BadRequestException('This pass is not available');
      }
      this.ensurePassInHours(product.name, product.subscriptionDuration, product.subscriptionUnit);

      const duration = product.subscriptionDuration ?? 1;
      const unit = (product.subscriptionUnit ?? ESubscriptionUnit.DAY) as ESubscriptionUnit;
      const endDate = periodEnd(startDate, duration, unit);
      const unitPrice = Number(product.price);
      const total = round3(unitPrice);
      const pointsCost = pointsCostFor(total);

      const result = await this.prisma.$transaction(async (tx) => {
        // The checks above are a fast path; repeat them under the customer lock so a double-click
        // (two requests in flight) can't create two passes.
        await lockClientRow(tx, clientId);
        const active = await this.activePasses(clientId, tx);
        const live = usable(active);
        if (currentPass(live, startDate)) {
          throw new ConflictException('You already have an active membership');
        }
        if (endedMorning(active)) throw new ConflictException(MORNING_PASS_ENDED);
        this.assertFitsBefore(nextPass(live, startDate), startDate, duration, unit);
        if (await this.findTodayEspaceApplication(clientId, tx)) {
          throw new ConflictException('You already have a pass for today');
        }

        const number = await allocateSubscriptionNumber(tx, duration, unit);
        const subscription = await tx.subscription.create({
          data: {
            ...(number !== undefined && { number }),
            status: ESubscriptionStatus.DRAFT,
            clientId,
            productId: product.id,
            productName: product.name,
            duration,
            unit,
            startDate,
            endDate,
            unitPrice,
            discountType: 'PERCENT',
            discountPct: 0,
            discountAmount: 0,
            taxRate: 0,
            subtotal: total,
            taxAmount: 0,
            total,
            amountPaid: total,
            note: ESPACE_REWARD_NOTE,
            createdById: userId,
            activatedAt: null,
          },
          select: {
            id: true,
            number: true,
            status: true,
            productName: true,
            total: true,
            amountPaid: true,
            startDate: true,
            endDate: true,
          },
        });

        const { balanceAfter } = await this.pointsService.spendRedemption(
          clientId,
          pointsCost,
          'Subscription',
          subscription.id,
          tx,
        );

        return { subscription, balanceAfter };
      });

      await this.notificationService.notifyStaff({
        type: ENotificationType.STUDENT_REWARD_REDEEMED,
        title: `Récompense pass — ${clientName}`,
        body: `${result.subscription.productName} · ${formatSubscriptionNumber(result.subscription.number)} · ${pointsCost} pts`,
        data: {
          kind: 'pass',
          subscriptionId: result.subscription.id,
          number: result.subscription.number,
          productName: result.subscription.productName,
          clientId,
          clientName,
          total,
          pointsCost,
        },
      });

      return {
        kind: 'pass' as const,
        pointsCost,
        pointsBalance: result.balanceAfter,
        subscription: {
          id: result.subscription.id,
          number: result.subscription.number,
          status: result.subscription.status,
          productName: result.subscription.productName,
          total: Number(result.subscription.total),
          amountPaid: Number(result.subscription.amountPaid),
          startDate: result.subscription.startDate,
          endDate: result.subscription.endDate,
        },
      };
    }

    const product = await this.prisma.posProduct.findFirst({
      where: { AND: [{ id: dto.productId }, this.buvetteProductsWhere()] },
      select: {
        id: true,
        name: true,
        price: true,
        taxRate: true,
        type: true,
        stockQty: true,
      },
    });
    if (!product) {
      throw new BadRequestException('This product is not available');
    }
    if (product.type === 'STOCKABLE' && Number(product.stockQty) + 1e-9 < quantity) {
      throw new BadRequestException(`Insufficient stock for ${product.name}`);
    }

    const { lines, untaxed, taxTotal, total } = buildDocumentLines([
      {
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: Number(product.price),
        discountPct: 0,
        taxRate: Number(product.taxRate),
      },
    ]);
    const pointsCost = pointsCostFor(total);

    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.saleOrder.create({
        data: {
          clientId,
          salespersonId: userId,
          note: ESPACE_REWARD_NOTE,
          untaxed,
          taxTotal,
          total,
          amountPaid: total,
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          lines: { create: lines },
        },
        select: {
          id: true,
          number: true,
          status: true,
          total: true,
          amountPaid: true,
          lines: {
            orderBy: { sortOrder: 'asc' },
            select: {
              productId: true,
              productName: true,
              quantity: true,
              total: true,
            },
          },
        },
      });

      for (const line of order.lines) {
        if (!line.productId) continue;
        await takeStock(tx, product, Number(line.quantity));
      }

      const { balanceAfter } = await this.pointsService.spendRedemption(
        clientId,
        pointsCost,
        'SaleOrder',
        order.id,
        tx,
      );

      return { order, balanceAfter };
    });

    const orderTotal = Number(result.order.total);
    const itemCount = result.order.lines.reduce((sum, line) => sum + Number(line.quantity), 0);
    await this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_REWARD_REDEEMED,
      title: `Récompense buvette — ${clientName}`,
      body: `${formatSaleNumber(result.order.number)} · ${itemCount} article(s) · ${pointsCost} pts`,
      data: {
        kind: 'buvette',
        saleOrderId: result.order.id,
        number: result.order.number,
        productName: product.name,
        clientId,
        clientName,
        total: orderTotal,
        itemCount,
        pointsCost,
      },
    });

    return {
      kind: 'buvette' as const,
      pointsCost,
      pointsBalance: result.balanceAfter,
      order: {
        id: result.order.id,
        number: result.order.number,
        status: result.order.status,
        total: orderTotal,
        amountPaid: Number(result.order.amountPaid),
        lines: result.order.lines.map((line) => ({
          productId: line.productId,
          productName: line.productName,
          quantity: Number(line.quantity),
          total: Number(line.total),
        })),
      },
    };
  }

  async leaderboard(userId: string, query: StudentLeaderboardQueryDto) {
    const type = query.type ?? 'hours';
    const [me, programStartedAt] = await Promise.all([
      this.resolveClient(userId),
      this.pointsService.getProgramStartedAt(),
    ]);
    const monthStart = startOfMonth();
    const monthEnd = endOfMonth();
    const rankingFrom = programStartedAt > monthStart ? programStartedAt : monthStart;

    const scores =
      type === 'hours'
        ? this.monthlyStudyDays(rankingFrom, monthEnd).then((rows) => rows.map((row) => [row.clientId, row.days] as const))
        : this.monthlyPurchasePoints(rankingFrom, monthEnd).then((rows) => rows.map((row) => [row.clientId, row.points] as const));
    const unit = type === 'hours' ? ('days' as const) : ('pts' as const);

    const [scoreRows, students] = await Promise.all([
      scores,
      // Full classement: every active student-linked client, zeros at the bottom.
      this.prisma.user.findMany({
        where: {
          deletedAt: null,
          role: ERole.STUDENT,
          status: EStatus.ACTIVE,
          creditClientId: { not: null },
          creditClient: { deletedAt: null },
        },
        select: {
          creditClient: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      }),
    ]);
    const scoreByClient = new Map<string, number>(scoreRows);

    const ranked = students
      .map((row) => row.creditClient)
      .filter((client): client is NonNullable<typeof client> => Boolean(client))
      .map((client) => ({
        clientId: client.id,
        firstName: client.firstName,
        lastName: client.lastName,
        value: scoreByClient.get(client.id) ?? 0,
        unit,
      }))
      .sort((a, b) => {
        if (b.value !== a.value) return b.value - a.value;
        const last = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
        if (last !== 0) return last;
        return a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
      })
      .map((row, index) => ({
        rank: index + 1,
        ...row,
      }));

    // Students see each other as first name + last initial ("Bilel B."): the full last name
    // is never sent to other students.
    const myIndex = ranked.findIndex((entry) => entry.clientId === me.creditClient?.id);
    // The home page shows a rank and one rival: the student above, or the one below the first.
    const nearest = myIndex === -1 ? [] : ranked.slice(Math.max(0, myIndex - 1), Math.max(2, myIndex + 1));
    const entries = (query.around === 'me' ? nearest : ranked).map((entry) => ({
      rank: entry.rank,
      clientId: entry.clientId,
      firstName: entry.firstName,
      lastName: lastInitial(entry.lastName),
      value: entry.value,
      unit: entry.unit,
    }));

    return {
      type,
      period: 'month' as const,
      available: true,
      from: rankingFrom,
      to: monthEnd,
      entries,
    };
  }

  async pointsHistory(userId: string, query: StudentPointsHistoryQueryDto) {
    const user = await this.resolveClient(userId);
    if (!user.creditClient) {
      return {
        data: [] as {
          id: string;
          delta: number;
          balanceAfter: number;
          reason: string;
          label: string | null;
          refType: string | null;
          refId: string | null;
          note: string | null;
          createdAt: Date;
        }[],
        meta: { total: 0, page: 1, perPage: query.perPage ?? 20, pageCount: 1 },
      };
    }
    const page = query.page ?? 1;
    const perPage = query.perPage ?? 20;
    const where: Prisma.StudentPointLedgerWhereInput = { clientId: user.creditClient.id };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.studentPointLedger.count({ where }),
      this.prisma.studentPointLedger.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const posOrderIds = [
      ...new Set(rows.filter((r) => r.refType === 'PosOrder' && r.refId).map((r) => r.refId!)),
    ];
    const subscriptionIds = new Set(
      rows.filter((r) => r.refType === 'Subscription' && r.refId).map((r) => r.refId!),
    );
    const saleOrderIds = new Set(
      rows.filter((r) => r.refType === 'SaleOrder' && r.refId).map((r) => r.refId!),
    );

    const posOrders = posOrderIds.length
      ? await this.prisma.posOrder.findMany({
          where: { id: { in: posOrderIds } },
          select: {
            id: true,
            number: true,
            lines: {
              orderBy: { id: 'asc' },
              take: 5,
              select: {
                productName: true,
                productId: true,
                saleOrderId: true,
                subscriptionId: true,
              },
            },
          },
        })
      : [];

    // Till lines that settle a sale/subscription store the document number as productName
    // (e.g. S00003) — resolve the real product names from those documents.
    for (const order of posOrders) {
      for (const line of order.lines) {
        if (line.saleOrderId) saleOrderIds.add(line.saleOrderId);
        if (line.subscriptionId) subscriptionIds.add(line.subscriptionId);
      }
    }

    const [subscriptions, saleOrders] = await Promise.all([
      subscriptionIds.size
        ? this.prisma.subscription.findMany({
            where: { id: { in: [...subscriptionIds] } },
            select: { id: true, number: true, productName: true },
          })
        : Promise.resolve([]),
      saleOrderIds.size
        ? this.prisma.saleOrder.findMany({
            where: { id: { in: [...saleOrderIds] } },
            select: {
              id: true,
              number: true,
              lines: {
                orderBy: { sortOrder: 'asc' },
                take: 3,
                select: { productName: true },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const posById = new Map(posOrders.map((o) => [o.id, o]));
    const subById = new Map(subscriptions.map((s) => [s.id, s]));
    const saleById = new Map(saleOrders.map((o) => [o.id, o]));

    const namesLabel = (names: string[]) => {
      const clean = names.map((n) => n.trim()).filter(Boolean);
      if (clean.length === 0) return null;
      if (clean.length === 1) return clean[0];
      if (clean.length === 2) return `${clean[0]}, ${clean[1]}`;
      return `${clean[0]}, ${clean[1]}…`;
    };

    const saleOrderLabel = (saleOrderId: string, fallback: string) => {
      const order = saleById.get(saleOrderId);
      return namesLabel(order?.lines.map((l) => l.productName) ?? []) ?? fallback;
    };

    const labelFor = (row: (typeof rows)[number]): string | null => {
      if (row.note?.trim()) return row.note.trim();
      if (!row.refId || !row.refType) return null;
      if (row.refType === 'PosOrder') {
        const order = posById.get(row.refId);
        if (!order) return null;
        const names = order.lines.map((line) => {
          if (line.saleOrderId) return saleOrderLabel(line.saleOrderId, line.productName);
          if (line.subscriptionId) {
            return subById.get(line.subscriptionId)?.productName?.trim() || line.productName;
          }
          return line.productName;
        });
        return namesLabel(names) ?? formatOrderNumber(order.number);
      }
      if (row.refType === 'Subscription') {
        const sub = subById.get(row.refId);
        return sub?.productName?.trim() || null;
      }
      if (row.refType === 'SaleOrder') {
        const order = saleById.get(row.refId);
        if (!order) return null;
        return saleOrderLabel(row.refId, formatSaleNumber(order.number));
      }
      return null;
    };

    return {
      data: rows.map((r) => ({
        id: r.id,
        delta: toPoints(r.delta),
        balanceAfter: toPoints(r.balanceAfter),
        reason: r.reason,
        label: labelFor(r),
        refType: r.refType,
        refId: r.refId,
        note: r.note,
        createdAt: r.createdAt,
      })),
      meta: {
        total,
        page,
        perPage,
        pageCount: Math.max(1, Math.ceil(total / perPage)),
      },
    };
  }
}
