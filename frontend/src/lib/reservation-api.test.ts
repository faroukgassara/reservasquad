import { describe, expect, it } from 'vitest';
import { toReservationInput } from './reservation-api';

const FORM = {
    title: ' Maths ',
    roomId: 'room',
    professorId: 'amine',
    startAt: '2026-12-24T10:00',
    endAt: '2026-12-24T12:00',
    notes: 'Projector',
    status: 'CONFIRMED' as const,
    isPaid: false,
};

describe('what the booking form sends', () => {
    it('sends the price, the texts trimmed and the times typed in Tunis', () => {
        expect(toReservationInput(FORM, 30)).toEqual({
            ...FORM,
            title: 'Maths',
            startAt: '2026-12-24T09:00:00.000Z',
            endAt: '2026-12-24T11:00:00.000Z',
            price: 30,
        });
    });

    it('sends an emptied title, note or teacher too, so that the server empties it', () => {
        const emptied = { ...FORM, title: ' ', notes: '', professorId: '' };
        // Through JSON, like the real call: a field left undefined never reaches the server.
        const sent = JSON.parse(JSON.stringify(toReservationInput(emptied, 30)));
        expect(sent).toMatchObject({ title: null, notes: null, professorId: null });
    });
});
