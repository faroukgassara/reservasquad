import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EReservationStatus, ENotificationType, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { formatAuditMoney } from 'src/common/utils/audit-format.util';
import { formatSaleNumber, round3 } from 'src/component/pos/pos.utils';
import type { BookRoomDto } from 'src/dto/student/room.dto';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notification/notification.service';
import { addDays } from '../opening-calendar/opening-calendar.rules';
import { OpeningCalendarService } from '../opening-calendar/opening-calendar.service';
import { refusingOverlaps } from '../reservation/overlap';
import { cancelRoomOrder, createRoomOrder, roomOrderLine } from '../reservation/room-order';
import { lockClientRow } from './student-points.service';
import {
  buildSlots,
  canStudentCancel,
  pickSlots,
  ROOM_CANCEL_HOURS,
  ROOM_DAYS_AHEAD,
  ROOM_MAX_COMING,
  ROOM_MAX_HOURS,
} from './student-room.rules';
import { tunisDayKey } from './tunis-time';

const bookingSelect = {
  id: true,
  startAt: true,
  endAt: true,
  price: true,
  isPaid: true,
  saleOrderId: true,
  saleOrder: { select: { amountPaid: true } },
  room: { select: { id: true, name: true, imageUrl: true } },
} as const;

type Booking = Prisma.ReservationGetPayload<{ select: typeof bookingSelect }>;
type Client = { id: string; firstName: string; lastName: string };

const nameOf = (client: Client) => `${client.firstName} ${client.lastName}`.trim();
const paidOf = (booking: Booking) => Number(booking.saleOrder?.amountPaid ?? 0);

/** Rooms students book and order in one go, and pay at the reception. */
@Injectable()
export class StudentRoomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openingCalendar: OpeningCalendarService,
    private readonly notificationService: NotificationService,
    private readonly auditService: AuditService,
  ) {}

  /** The rooms open to students, and my bookings to come or still to pay. */
  async overview(userId: string, now: Date = new Date()) {
    const client = await this.resolveClient(userId);
    const [rooms, bookings] = await Promise.all([
      this.prisma.room.findMany({
        where: { deletedAt: null, studentBookable: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, capacity: true, pricePerHour: true, imageUrl: true },
      }),
      this.prisma.reservation.findMany({
        where: {
          clientId: client.id,
          deletedAt: null,
          status: EReservationStatus.CONFIRMED,
          OR: [{ endAt: { gt: now } }, { isPaid: false }],
        },
        orderBy: { startAt: 'asc' },
        select: bookingSelect,
      }),
    ]);
    return {
      today: tunisDayKey(now),
      daysAhead: ROOM_DAYS_AHEAD,
      maxHours: ROOM_MAX_HOURS,
      maxComing: ROOM_MAX_COMING,
      cancelHours: ROOM_CANCEL_HOURS,
      rooms: rooms.map((room) => ({ ...room, pricePerHour: Number(room.pricePerHour) })),
      bookings: bookings.map((booking) => this.toView(booking, now)),
    };
  }

  /** The hours of one day. Taken hours say nothing about who has them. */
  async slots(roomId: string, date: string, now: Date = new Date()) {
    this.assertDay(date, now);
    await this.findRoom(roomId);
    return { date, slots: await this.daySlots(roomId, date, now) };
  }

  async book(userId: string, dto: BookRoomDto, now: Date = new Date()) {
    const client = await this.resolveClient(userId);
    this.assertDay(dto.date, now);
    const room = await this.findRoom(dto.roomId);
    const chosen = pickSlots(await this.daySlots(room.id, dto.date, now), new Date(dto.startAt), dto.hours);
    if (!chosen) throw new ConflictException('These hours are no longer free');

    const price = round3(Number(room.pricePerHour) * dto.hours);
    const name = roomOrderLine(room.name, chosen.startAt, chosen.endAt);
    // Somebody taking the room in between is refused by the database, and the order goes with it.
    const { booking, order } = await refusingOverlaps(() =>
      this.prisma.$transaction(async (tx) => {
        // One student booking twice at once waits here, so the limits below hold.
        await lockClientRow(tx, client.id);
        await this.assertLimits(tx, client.id, now);
        const order =
          price > 0 ? await createRoomOrder(tx, { clientId: client.id, salespersonId: userId, name, price }) : null;
        const booking = await tx.reservation.create({
          data: {
            roomId: room.id,
            clientId: client.id,
            saleOrderId: order?.id ?? null,
            startAt: chosen.startAt,
            endAt: chosen.endAt,
            price,
            isPaid: price === 0,
            paidAt: price === 0 ? now : null,
            createdById: userId,
          },
          select: bookingSelect,
        });
        return { booking, order };
      }),
    );

    const amount = order ? `${formatSaleNumber(order.number)} · ${formatAuditMoney(price)}` : formatAuditMoney(price);
    await this.auditService.log({
      entityType: 'RESERVATION',
      entityId: booking.id,
      action: 'CREATE',
      userId,
      summary: `Salle réservée depuis l’espace étudiant : ${nameOf(client)} · ${name} · ${amount}`,
      metadata: { reservationId: booking.id, saleOrderId: order?.id, startAt: chosen.startAt, endAt: chosen.endAt, price },
    });
    await this.notifyStaff(client, `Salle réservée — ${nameOf(client)}`, `${name} · ${amount}`, {
      reservationId: booking.id,
      roomName: room.name,
      startAt: chosen.startAt.toISOString(),
      endAt: chosen.endAt.toISOString(),
      price,
      cancelled: false,
    });
    return this.toView(booking, now);
  }

  async cancel(userId: string, id: string, now: Date = new Date()) {
    const client = await this.resolveClient(userId);
    const booking = await this.prisma.reservation.findFirst({
      where: { id, clientId: client.id, deletedAt: null, status: EReservationStatus.CONFIRMED },
      select: bookingSelect,
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (!canStudentCancel(booking.startAt, paidOf(booking), now)) {
      throw new BadRequestException('This booking cannot be cancelled here any more. Ask at the reception.');
    }
    await this.prisma.$transaction(async (tx) => {
      const order = booking.saleOrderId ? await cancelRoomOrder(tx, booking.saleOrderId) : null;
      const paidMeanwhile = order !== null && (order.refundDue || order.credits.length > 0);
      const cancelled = await tx.reservation.updateMany({
        where: {
          id,
          deletedAt: null,
          status: EReservationStatus.CONFIRMED,
          startAt: booking.startAt,
          saleOrderId: booking.saleOrderId,
        },
        data: { status: EReservationStatus.CANCELLED },
      });
      // Paid or moved since it was read: what was checked above no longer holds.
      if (paidMeanwhile || cancelled.count !== 1) {
        throw new ConflictException('This booking changed meanwhile: reload it');
      }
    });

    const name = roomOrderLine(booking.room.name, booking.startAt, booking.endAt);
    await this.auditService.log({
      entityType: 'RESERVATION',
      entityId: id,
      action: 'CANCEL',
      userId,
      summary: `Réservation annulée par l’étudiant : ${nameOf(client)} · ${name}`,
      metadata: { reservationId: id, saleOrderId: booking.saleOrderId },
    });
    await this.notifyStaff(client, `Réservation annulée — ${nameOf(client)}`, name, {
      reservationId: id,
      roomName: booking.room.name,
      startAt: booking.startAt.toISOString(),
      endAt: booking.endAt.toISOString(),
      price: Number(booking.price),
      cancelled: true,
    });
    return { id };
  }

  private async assertLimits(tx: Prisma.TransactionClient, clientId: string, now: Date) {
    const mine = { clientId, deletedAt: null, status: EReservationStatus.CONFIRMED };
    const unpaid = await tx.reservation.count({ where: { ...mine, isPaid: false, startAt: { lte: now } } });
    if (unpaid > 0) throw new ConflictException('Pay your earlier room booking first, at the reception');
    const coming = await tx.reservation.count({ where: { ...mine, endAt: { gt: now } } });
    if (coming >= ROOM_MAX_COMING) throw new ConflictException(`You already have ${coming} room bookings`);
  }

  private async daySlots(roomId: string, date: string, now: Date) {
    const ranges = await this.openingCalendar.rangesOn(date);
    const day = buildSlots(date, ranges, [], now);
    if (day.length === 0) return [];
    const busy = await this.prisma.reservation.findMany({
      where: {
        roomId,
        deletedAt: null,
        status: EReservationStatus.CONFIRMED,
        startAt: { lt: day[day.length - 1].endAt },
        endAt: { gt: day[0].startAt },
      },
      select: { startAt: true, endAt: true },
    });
    return buildSlots(date, ranges, busy, now);
  }

  private assertDay(date: string, now: Date) {
    const today = tunisDayKey(now);
    if (date < today || date > addDays(today, ROOM_DAYS_AHEAD)) {
      throw new BadRequestException(`Rooms can be booked up to ${ROOM_DAYS_AHEAD} days ahead`);
    }
  }

  private async findRoom(id: string) {
    const room = await this.prisma.room.findFirst({
      where: { id, deletedAt: null, studentBookable: true },
      select: { id: true, name: true, pricePerHour: true },
    });
    if (!room) throw new NotFoundException('This room cannot be booked');
    return room;
  }

  private async resolveClient(userId: string): Promise<Client> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { creditClient: { select: { id: true, firstName: true, lastName: true, deletedAt: true } } },
    });
    const client = user?.creditClient;
    if (!client || client.deletedAt) throw new ForbiddenException('No client linked');
    return client;
  }

  private notifyStaff(client: Client, title: string, body: string, data: Record<string, string | number | boolean>) {
    return this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_ROOM_BOOKED,
      title,
      body,
      data: { ...data, clientId: client.id, clientName: nameOf(client) },
    });
  }

  private toView(booking: Booking, now: Date) {
    return {
      id: booking.id,
      room: booking.room,
      startAt: booking.startAt,
      endAt: booking.endAt,
      price: Number(booking.price),
      isPaid: booking.isPaid,
      toPay: round3(Math.max(0, Number(booking.price) - paidOf(booking))),
      canCancel: canStudentCancel(booking.startAt, paidOf(booking), now),
    };
  }
}
