import { formatDateLong } from './format';
import type { VisitRequest } from './growth-api';
import { listText } from './visit';

/** The requests that visitors send from the public page, as the team reads and answers them. */

type Language = 'fr' | 'en' | 'ar';

/**
 * The first answer, ready to send. It is written for the visitor, in the language of their request:
 * these are not texts of the app. {name}, {when} and {what} are filled in for each person.
 */
const REPLIES: Record<Language, { visit: string; visitNoDay: string; room: string; roomNoDay: string }> = {
    fr: {
        visit: 'Bonjour {name}, ici Biblio Squad. Merci pour votre demande de visite. On vous attend {when} : c’est bon pour vous ? Nous sommes route de Mahdia, km 5,5, en face de la SONEDE.',
        visitNoDay:
            'Bonjour {name}, ici Biblio Squad. Merci pour votre demande de visite. Quel jour et à quelle heure voulez-vous passer ? Nous sommes route de Mahdia, km 5,5, en face de la SONEDE.',
        room: 'Bonjour {name}, ici Biblio Squad. Merci pour votre demande de salle : {what}. À quelle heure commencez-vous, et pour combien d’heures ? On vous confirme ensuite la salle et le prix.',
        roomNoDay:
            'Bonjour {name}, ici Biblio Squad. Merci pour votre demande de salle{what}. Quel jour, à quelle heure, et pour combien d’heures ? On vous confirme ensuite la salle et le prix.',
    },
    en: {
        visit: 'Hello {name}, this is Biblio Squad. Thank you for asking to visit us. We are expecting you on {when}: does that suit you? We are on Route de Mahdia, km 5.5, opposite SONEDE.',
        visitNoDay:
            'Hello {name}, this is Biblio Squad. Thank you for asking to visit us. Which day and what time would you like to come? We are on Route de Mahdia, km 5.5, opposite SONEDE.',
        room: 'Hello {name}, this is Biblio Squad. Thank you for asking about a room: {what}. What time do you start, and for how many hours? We will then confirm the room and the price.',
        roomNoDay:
            'Hello {name}, this is Biblio Squad. Thank you for asking about a room{what}. Which day, what time, and for how many hours? We will then confirm the room and the price.',
    },
    ar: {
        visit: 'مرحبًا {name}، معكم Biblio Squad. شكرًا على طلب الزيارة. ننتظركم يوم {when}: هل يناسبكم ذلك؟ نحن في طريق المهدية، كم 5.5، مقابل الصوناد.',
        visitNoDay:
            'مرحبًا {name}، معكم Biblio Squad. شكرًا على طلب الزيارة. في أي يوم وفي أي ساعة تودون القدوم؟ نحن في طريق المهدية، كم 5.5، مقابل الصوناد.',
        room: 'مرحبًا {name}، معكم Biblio Squad. شكرًا على طلب القاعة: {what}. في أي ساعة تبدؤون، ولكم ساعة؟ بعدها نؤكد لكم القاعة والسعر.',
        roomNoDay: 'مرحبًا {name}، معكم Biblio Squad. شكرًا على طلب القاعة{what}. في أي يوم وفي أي ساعة، ولكم ساعة؟ بعدها نؤكد لكم القاعة والسعر.',
    },
};

const MOMENTS: Record<Language, Record<NonNullable<VisitRequest['moment']>, string>> = {
    fr: { MORNING: 'le matin', AFTERNOON: 'l’après-midi', EVENING: 'le soir' },
    en: { MORNING: 'in the morning', AFTERNOON: 'in the afternoon', EVENING: 'in the evening' },
    ar: { MORNING: 'صباحًا', AFTERNOON: 'بعد الظهر', EVENING: 'مساءً' },
};

const PEOPLE: Record<Language, (count: number) => string> = {
    fr: (count) => `${count} ${count > 1 ? 'personnes' : 'personne'}`,
    en: (count) => `${count} ${count > 1 ? 'people' : 'person'}`,
    ar: (count) => `عدد الأشخاص ${count}`,
};

type Asked = Pick<VisitRequest, 'kind' | 'name' | 'locale' | 'wantedOn' | 'moment' | 'people'>;

export function replyMessage(request: Asked, today: string): string {
    const language: Language = request.locale === 'en' || request.locale === 'ar' ? request.locale : 'fr';
    const day = request.wantedOn && request.wantedOn >= today ? request.wantedOn : null;
    const when = day && listText([formatDateLong(day, language), request.moment && MOMENTS[language][request.moment]], language);
    const people = request.people ? PEOPLE[language](request.people) : null;
    const texts = REPLIES[language];
    const fill = (text: string, what = '') =>
        text.replace('{name}', request.name.trim()).replace('{when}', when ?? '').replace('{what}', what);

    if (request.kind === 'VISIT') return fill(when ? texts.visit : texts.visitNoDay);
    if (when) return fill(texts.room, listText([people, when], language));
    return fill(texts.roomNoDay, people ? ` (${people})` : '');
}

/** Opens WhatsApp on this person's number, with the text already written. */
export function whatsappUrl(number: string, text: string): string {
    return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** "20 123 456" for a Tunisian number, as people say it. */
export function phoneText(phone: string): string {
    const local = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(phone);
    return local ? local.slice(1).join(' ') : phone;
}

/** Who to answer, who should come, and what is over. */
export const REQUEST_GROUPS = ['NEW', 'CONTACTED', 'CLOSED'] as const;
export type RequestGroup = (typeof REQUEST_GROUPS)[number];

const groupOf = ({ status }: VisitRequest): RequestGroup => (status === 'CAME' || status === 'LOST' ? 'CLOSED' : status);
const receivedFirst = (a: VisitRequest, b: VisitRequest) => a.createdAt.localeCompare(b.createdAt);
const closedAt = (request: VisitRequest) => request.cameAt ?? request.createdAt;
/** Each list starts with the one that matters most: the longest wait, the next visit, the latest news. */
const ORDER: Record<RequestGroup, (a: VisitRequest, b: VisitRequest) => number> = {
    NEW: receivedFirst,
    CONTACTED: (a, b) => (a.wantedOn ?? '9').localeCompare(b.wantedOn ?? '9') || receivedFirst(a, b),
    CLOSED: (a, b) => closedAt(b).localeCompare(closedAt(a)),
};

/** `kept`: moved elsewhere a moment ago, they stay in view until the list is changed. */
export function requestsIn(group: RequestGroup, requests: VisitRequest[], kept: string[] = []): VisitRequest[] {
    return requests.filter((request) => groupOf(request) === group || kept.includes(request.id)).sort(ORDER[group]);
}

const PATIENCE_MS = 24 * 60 * 60 * 1000;

export function waitingTooLong(request: Pick<VisitRequest, 'status' | 'createdAt'>, now: Date): boolean {
    return request.status === 'NEW' && now.getTime() - Date.parse(request.createdAt) > PATIENCE_MS;
}

/** What the requests became. Somebody who bought came, even when nobody noted the visit. */
export function visitFigures(requests: VisitRequest[]): { requests: number; came: number; customers: number; spent: number } {
    const customers = requests.filter((request) => request.bought);
    return {
        requests: requests.length,
        came: requests.filter((request) => request.status === 'CAME' || request.bought).length,
        customers: customers.length,
        spent: customers.reduce((sum, request) => sum + (request.bought?.amount ?? 0), 0),
    };
}
