import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { addDays, type ResolvedDate } from '../opening-calendar/opening-calendar.rules';
import { OpeningCalendarService } from '../opening-calendar/opening-calendar.service';
import { publicPassesWhere } from '../student/public-passes';
import { isNightSupplement } from '../student/student-pass-windows';
import { tunisDayKey } from '../student/tunis-time';
import { companyPack, describePass, type PassProduct, sortPasses } from './public-visit.rules';
import { VisitRequestService } from './visit-request.service';

const DAYS_SHOWN = 7;
const PRODUCT = { id: true, name: true, price: true, subscriptionDuration: true, subscriptionUnit: true } as const;
const openingDay = ({ date, closed, note, ranges }: ResolvedDate) => ({ date, closed, note, ranges });

/** Everything the public page says about prices, rooms and hours, read from what the team already keeps. */
@Injectable()
export class PublicVisitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: OpeningCalendarService,
    private readonly requests: VisitRequestService,
  ) {}

  async view(now: Date = new Date()) {
    const onSale = { deletedAt: null, availableInPos: true, visibleToClients: true };
    const [passes, extras, packs, rooms, hours, requestsOpen] = await Promise.all([
      this.prisma.posProduct.findMany({ where: publicPassesWhere(), select: PRODUCT }),
      this.prisma.posProduct.findMany({ where: { ...onSale, name: { contains: 'nuit', mode: 'insensitive' } }, select: { name: true, price: true } }),
      this.prisma.posProduct.findMany({
        where: {
          ...onSale,
          name: { startsWith: 'Pack', mode: 'insensitive' },
          subscriptionDuration: { gt: 0 },
          subscriptionUnit: { in: ['MONTH', 'YEAR'] },
        },
        orderBy: { price: 'asc' },
        select: PRODUCT,
      }),
      this.prisma.room.findMany({
        where: { deletedAt: null },
        orderBy: [{ capacity: 'desc' }, { name: 'asc' }],
        select: { id: true, name: true, capacity: true, pricePerHour: true, imageUrl: true },
      }),
      this.hours(now),
      this.requests.ready(),
    ]);
    const priced = (product: (typeof passes)[number]): PassProduct => ({ ...product, price: Number(product.price) });
    const nightExtra = extras.find((product) => isNightSupplement(product.name));
    return {
      passes: sortPasses(passes.map((product) => describePass(priced(product)))),
      nightExtra: nightExtra ? Number(nightExtra.price) : null,
      companyPacks: packs.map((product) => companyPack(priced(product))),
      rooms: rooms.map((room) => ({ ...room, pricePerHour: Number(room.pricePerHour) })),
      hours,
      /** False until the owner adds the table: the page then sends the request through WhatsApp. */
      requestsOpen,
    };
  }

  private async hours(now: Date) {
    const today = tunisDayKey(now);
    const yesterday = addDays(today, -1);
    const [calendar, ranges] = await Promise.all([
      this.calendar.studentCalendar(today, addDays(today, DAYS_SHOWN - 1), now),
      this.calendar.rangesOn(yesterday),
    ]);
    if (!calendar.configured) return null;
    return { before: { date: yesterday, ranges }, days: calendar.days.map(openingDay), nextOpen: calendar.nextOpen?.date ?? null };
  }
}
