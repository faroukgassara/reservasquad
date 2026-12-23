import { describe, expect, it } from 'vitest';
import type { VisitRequest } from './growth-api';
import { phoneText, replyMessage, requestsIn, visitFigures, waitingTooLong, whatsappUrl } from './visit-requests';

const request = (more: Partial<VisitRequest> = {}): VisitRequest => ({
    id: 'a',
    kind: 'VISIT',
    status: 'NEW',
    name: 'Sarra Ben Ali',
    phone: '+21620123456',
    whatsapp: '21620123456',
    profile: null,
    wantedOn: null,
    moment: null,
    people: null,
    message: null,
    source: null,
    locale: 'fr',
    createdAt: '2026-12-22T09:00:00.000Z',
    contactedAt: null,
    cameAt: null,
    handledBy: null,
    client: null,
    bought: null,
    ...more,
});
const TODAY = '2026-12-23';

describe('the answer to a visit request', () => {
    it('confirms the day that was asked', () => {
        expect(replyMessage(request({ wantedOn: '2026-12-24', moment: 'EVENING' }), TODAY)).toBe(
            'Bonjour Sarra Ben Ali, ici Biblio Squad. Merci pour votre demande de visite. On vous attend jeudi 24 décembre, le soir : c’est bon pour vous ? Nous sommes route de Mahdia, km 5,5, en face de la SONEDE.',
        );
    });

    it('asks for a day when there is none, or when it is over', () => {
        const ask = 'Quel jour et à quelle heure voulez-vous passer ?';
        expect(replyMessage(request(), TODAY)).toContain(ask);
        expect(replyMessage(request({ wantedOn: '2026-12-22', moment: 'MORNING' }), TODAY)).toContain(ask);
    });

    it('asks a trainer what the desk needs to give a price', () => {
        expect(replyMessage(request({ kind: 'ROOM', people: 15, wantedOn: '2026-12-24', moment: 'MORNING' }), TODAY)).toBe(
            'Bonjour Sarra Ben Ali, ici Biblio Squad. Merci pour votre demande de salle : 15 personnes, jeudi 24 décembre, le matin. À quelle heure commencez-vous, et pour combien d’heures ? On vous confirme ensuite la salle et le prix.',
        );
        expect(replyMessage(request({ kind: 'ROOM' }), TODAY)).toContain('demande de salle. Quel jour, à quelle heure, et pour combien d’heures ?');
    });

    it('writes in the language of the visitor', () => {
        const wanted = { wantedOn: '2026-12-24', moment: 'EVENING' } as const;
        expect(replyMessage(request({ locale: 'en', ...wanted }), TODAY)).toContain('We are expecting you on Thursday 24 December, in the evening');
        expect(replyMessage(request({ locale: 'ar', ...wanted }), TODAY)).toContain('ننتظركم يوم الخميس');
        expect(replyMessage(request({ locale: 'de' }), TODAY)).toContain('Bonjour');
    });

    it('opens WhatsApp with the text, accents and line breaks kept', () => {
        const url = whatsappUrl('21620123456', 'Été & café\nà 4 DT ?');
        expect(url.startsWith('https://wa.me/21620123456?text=')).toBe(true);
        expect(new URL(url).searchParams.get('text')).toBe('Été & café\nà 4 DT ?');
    });
});

describe('the requests on the page', () => {
    it('shows a Tunisian number as people say it', () => {
        expect(phoneText('+21620123456')).toBe('20 123 456');
        expect(phoneText('+33612345678')).toBe('+33612345678');
    });

    it('puts the longest wait first, then the next visit, then the latest closed one', () => {
        const all = [
            request({ id: 'new-late', createdAt: '2026-12-22T09:00:00Z' }),
            request({ id: 'new-early', createdAt: '2026-12-20T09:00:00Z' }),
            request({ id: 'no-day', status: 'CONTACTED', createdAt: '2026-12-22T10:00:00Z' }),
            request({ id: 'friday', status: 'CONTACTED', wantedOn: '2026-12-25' }),
            request({ id: 'thursday', status: 'CONTACTED', wantedOn: '2026-12-24' }),
            request({ id: 'came', status: 'CAME', createdAt: '2026-12-01T09:00:00Z', cameAt: '2026-12-21T09:00:00Z' }),
            request({ id: 'lost', status: 'LOST', createdAt: '2026-12-10T09:00:00Z' }),
        ];
        const ids = (group: Parameters<typeof requestsIn>[0], kept?: string[]) => requestsIn(group, all, kept).map((one) => one.id);
        expect(ids('NEW')).toEqual(['new-early', 'new-late']);
        expect(ids('CONTACTED')).toEqual(['thursday', 'friday', 'no-day']);
        expect(ids('CLOSED')).toEqual(['came', 'lost']);
        // Answered a moment ago: the line stays where the eye left it.
        expect(ids('NEW', ['no-day'])).toEqual(['new-early', 'new-late', 'no-day']);
    });

    it('warns about a person who has waited a whole day', () => {
        const at = (hours: number) => new Date(Date.parse('2026-12-22T09:00:00Z') + hours * 3_600_000);
        expect(waitingTooLong(request(), at(23))).toBe(false);
        expect(waitingTooLong(request(), at(25))).toBe(true);
        expect(waitingTooLong(request({ status: 'CONTACTED' }), at(25))).toBe(false);
    });

    it('counts what the requests became', () => {
        const bought = { amount: 28, count: 1 };
        const all = [
            request(),
            request({ status: 'CAME', bought }),
            request({ status: 'CAME' }),
            // Bought at the desk, and nobody noted the visit.
            request({ status: 'CONTACTED', bought: { amount: 6.5, count: 2 } }),
        ];
        expect(visitFigures(all)).toEqual({ requests: 4, came: 3, customers: 2, spent: 34.5 });
        expect(visitFigures([])).toEqual({ requests: 0, came: 0, customers: 0, spent: 0 });
    });
});
