import { COMPANY } from './company';
import { addDays, toIsoDateKey } from './date-utils';
import { formatNumber, toTunisInput } from './format';

/** The public first-visit page: what the API says, and how the page reads it. */

export type PublicPassKind = 'MORNING' | 'EVENING' | 'DAY' | 'LONG' | 'OTHER';

export interface PublicPass {
    id: string;
    name: string;
    price: number;
    kind: PublicPassKind;
    duration: number | null;
    unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | null;
    perDay: number | null;
    hours: { from: string; to: string } | null;
}

export interface PublicRoom {
    id: string;
    name: string;
    capacity: number;
    pricePerHour: number;
    imageUrl: string | null;
}

export interface CompanyPack {
    id: string;
    name: string;
    price: number;
    perMonth: number;
}

interface TimeRange {
    opens: string;
    closes: string;
}

export interface VisitHours {
    /** The day before today: its evening may end after midnight. */
    before: { date: string; ranges: TimeRange[] };
    /** Today and the six days after it. */
    days: { date: string; closed: boolean; note: string | null; ranges: TimeRange[] }[];
    /** The first open day, when today is closed. */
    nextOpen: string | null;
}

export interface VisitInfo {
    passes: PublicPass[];
    nightExtra: number | null;
    companyPacks: CompanyPack[];
    rooms: PublicRoom[];
    hours: VisitHours | null;
    /** False while the server cannot keep requests: the form then writes a WhatsApp message. */
    requestsOpen: boolean;
}

/** The publics that have a page of their own. `slug` is its address, the same in the three languages. */
export const VISIT_PROFILES = [
    { key: 'students', slug: 'etudiants' },
    { key: 'medicine', slug: 'medecine' },
    { key: 'freelancers', slug: 'freelances' },
    { key: 'trainers', slug: 'formateurs' },
    { key: 'companies', slug: 'entreprises' },
] as const;
export type VisitProfile = (typeof VISIT_PROFILES)[number]['key'];

export function profileOfSlug(slug: string): VisitProfile | null {
    return VISIT_PROFILES.find((profile) => profile.slug === slug)?.key ?? null;
}

// Hours

const minutesOf = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
};

/** "20:00–02:00" ends the day after. */
const closingMinute = ({ opens, closes }: TimeRange) =>
    minutesOf(closes) + (minutesOf(closes) <= minutesOf(opens) ? 24 * 60 : 0);

function tunisNow(now: Date) {
    const [today, time] = toTunisInput(now).split('T');
    return { today, minute: minutesOf(time) };
}

export type OpeningStatus =
    | { kind: 'OPEN'; until: string }
    | { kind: 'TODAY'; at: string }
    | { kind: 'LATER'; date: string; at: string | null };

/** Open now, later today, or another day. Null when nobody has set the hours. */
export function openingStatus(hours: VisitHours | null, now: Date): OpeningStatus | null {
    if (!hours) return null;
    const { today, minute } = tunisNow(now);
    for (const day of [hours.before, ...hours.days]) {
        const past = day.date < today;
        // Of the days gone by, only the evening of yesterday can still go on: 00:30 is its 24:30.
        if (past && nearDay(today, day.date) !== 'tomorrow') continue;
        const elapsed = past ? minute + 24 * 60 : minute;
        for (const range of day.ranges) {
            if (day.date > today) return { kind: 'LATER', date: day.date, at: range.opens };
            if (elapsed < minutesOf(range.opens)) return { kind: 'TODAY', at: range.opens };
            if (elapsed < closingMinute(range)) return { kind: 'OPEN', until: range.closes };
        }
    }
    return hours.nextOpen ? { kind: 'LATER', date: hours.nextOpen, at: null } : null;
}

/** A day that has a shorter name. The next open day is not always tomorrow. */
export function nearDay(key: string, today: string): 'today' | 'tomorrow' | null {
    if (key === today) return 'today';
    const [year, month, date] = today.split('-').map(Number);
    return key === toIsoDateKey(addDays(new Date(year, month - 1, date), 1)) ? 'tomorrow' : null;
}

const DAYS_OFFERED = 5;
/** Coming for less than this is not a visit. */
const MINUTES_NEEDED = 60;

/** The days a visitor can choose, "2026-12-22": the next open ones. */
export function visitDays(hours: VisitHours | null, now: Date): string[] {
    const { today, minute } = tunisNow(now);
    if (!hours) {
        const [year, month, date] = today.split('-').map(Number);
        return Array.from({ length: DAYS_OFFERED }, (_, index) => toIsoDateKey(addDays(new Date(year, month - 1, date), index)));
    }
    const open = hours.days.filter(
        (day) =>
            day.date > today ||
            (day.date === today && day.ranges.some((range) => closingMinute(range) - minute >= MINUTES_NEEDED)),
    );
    const dates = open.filter((day) => day.ranges.length > 0).map((day) => day.date);
    return dates.length || !hours.nextOpen ? dates.slice(0, DAYS_OFFERED) : [hours.nextOpen];
}

/** The hours, when the seven days have the same ones: one line says it all. */
export function sameHoursEveryDay(hours: VisitHours | null): TimeRange[] | null {
    const first = hours?.days[0]?.ranges;
    if (!hours || !first?.length) return null;
    const written = JSON.stringify(first);
    return hours.days.every((day) => JSON.stringify(day.ranges) === written) ? first : null;
}

export type Sky = 'day' | 'evening' | 'night';

/** What the window of the drawing shows: the light outside in Tunis. */
export function skyAt(now: Date): Sky {
    const hour = Number(toTunisInput(now).slice(11, 13));
    if (hour >= 7 && hour < 17) return 'day';
    return hour >= 17 && hour < 20 ? 'evening' : 'night';
}

// Prices

/** The passes of one day on the line of its hours: 0 is the start of the day, 100 its end. */
export function dayLine(passes: PublicPass[]): { pass: PublicPass; start: number; length: number }[] {
    const spans = passes.flatMap((pass) => {
        if (!pass.hours) return [];
        const range = { opens: pass.hours.from, closes: pass.hours.to };
        return [{ pass, from: minutesOf(range.opens), to: closingMinute(range) }];
    });
    const opens = Math.min(...spans.map((span) => span.from));
    const length = Math.max(...spans.map((span) => span.to)) - opens;
    const at = (minute: number) => ((minute - opens) / length) * 100;
    return spans.map(({ pass, from, to }) => ({ pass, start: at(from), length: at(to) - at(from) }));
}

export function startingPrice(passes: PublicPass[]): number | null {
    return passes.length ? Math.min(...passes.map((pass) => pass.price)) : null;
}

// The request form

export const VISIT_MOMENTS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;
export type VisitMoment = (typeof VISIT_MOMENTS)[number];

/** In minutes of the day: from, until. */
const MOMENT_SPANS: Record<VisitMoment, [number, number]> = {
    MORNING: [0, 12 * 60],
    AFTERNOON: [12 * 60, 18 * 60],
    EVENING: [18 * 60, 24 * 60],
};
const WHOLE_DAY: TimeRange = { opens: '00:00', closes: '00:00' };

/** The moments a visitor can choose for this day: when the place is open and, today, those that are not over. */
export function visitMoments(hours: VisitHours | null, date: string | null, now: Date): VisitMoment[] {
    const { today, minute } = tunisNow(now);
    const ranges = hours?.days.find((day) => day.date === date)?.ranges ?? [WHOLE_DAY];
    const earliest = date === today ? minute : 0;
    return VISIT_MOMENTS.filter((moment) => {
        const [from, until] = MOMENT_SPANS[moment];
        return ranges.some(
            (range) => Math.min(closingMinute(range), until) - Math.max(minutesOf(range.opens), from, earliest) >= MINUTES_NEEDED,
        );
    });
}

const PHONE_DIGITS = { min: 8, max: 15 };

/** What stops the form before it is sent. The server has the last word on the phone number. */
export function visitFormErrors({ name, phone }: { name: string; phone: string }): { name: boolean; phone: boolean } {
    const digits = phone.match(/[0-9٠-٩]/g)?.length ?? 0;
    return {
        name: name.trim().length < 2,
        phone: digits < PHONE_DIGITS.min || digits > PHONE_DIGITS.max || /[^\d٠-٩\s+().-]/.test(phone),
    };
}

// Words

const MIDNIGHT: Record<string, string> = { fr: 'minuit', en: 'midnight', ar: 'منتصف الليل' };

/** "8 h" in French, "8:00" elsewhere, and midnight in words. */
export function hourText(time: string, locale: string): string {
    if (time === '00:00') return MIDNIGHT[locale] ?? time;
    const [hours, minutes] = time.split(':');
    if (locale !== 'fr') return `${Number(hours)}:${minutes}`;
    return minutes === '00' ? `${Number(hours)}\u00A0h` : `${Number(hours)}\u00A0h\u00A0${minutes}`;
}

/** "28 DT", "3,43 DT": round prices without the three zeros of the invoices. */
export function priceText(price: number, locale: string): string {
    const amount = formatNumber(price, { maximumFractionDigits: 2 }, locale).replace(/\s/g, '\u00A0');
    return `${amount}\u00A0${locale === 'ar' ? 'د.ت' : 'DT'}`;
}

/** "18 places, 15 DT", with the comma of the language. */
export function listText(parts: (string | null | false | undefined)[], locale: string): string {
    return parts.filter(Boolean).join(locale === 'ar' ? '، ' : ', ');
}

export function whatsappUrl(message: string): string {
    return `https://wa.me/216${COMPANY.phone}?text=${encodeURIComponent(message)}`;
}

// Where a visitor comes from

export interface VisitSource {
    source: string;
    at: string;
}

export const VISIT_SOURCE_KEY = 'bs-visit-source';
const SOURCE_KEPT_MS = 90 * 24 * 60 * 60 * 1000;

const REFERRERS: [RegExp, string][] = [
    [/(^|\.)google\.[a-z.]{2,6}$/, 'google'],
    [/(^|\.)instagram\.com$/, 'instagram'],
    [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
    [/(^|\.)tiktok\.com$/, 'tiktok'],
    [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
    [/^(www\.)?bibliosquad\.com$/, 'website'],
];

function sourceOfReferrer(referrer: string): string | null {
    try {
        const { hostname } = new URL(referrer);
        return REFERRERS.find(([pattern]) => pattern.test(hostname))?.[1] ?? null;
    } catch {
        return null;
    }
}

function readStored(stored: string | null): VisitSource | null {
    try {
        const value = JSON.parse(stored ?? 'null') as VisitSource | null;
        return value && typeof value.source === 'string' && !Number.isNaN(Date.parse(value.at)) ? value : null;
    } catch {
        return null;
    }
}

/** The first place that sent this visitor here. It stays for three months: that is what made them know us. */
export function rememberedSource(from: { search: string; referrer: string; stored: string | null; now: Date }): VisitSource | null {
    const kept = readStored(from.stored);
    if (kept && from.now.getTime() - Date.parse(kept.at) < SOURCE_KEPT_MS) return kept;
    const named = new URLSearchParams(from.search).get('src')?.trim().toLowerCase().slice(0, 60);
    const source = named || sourceOfReferrer(from.referrer);
    return source ? { source, at: from.now.toISOString() } : null;
}
