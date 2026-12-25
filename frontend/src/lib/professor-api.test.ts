import { describe, expect, it } from 'vitest';
import { toProfessorInput } from './professor-api';

const FORM = {
    firstName: ' Amine ',
    lastName: 'Ben Salah',
    email: 'amine@test.tn',
    phone: '55123456',
    specialty: 'Maths',
    specialPrice: '40',
};

describe('what the teacher form sends', () => {
    it('sends every field, trimmed', () => {
        expect(toProfessorInput(FORM)).toEqual({ ...FORM, firstName: 'Amine', specialPrice: 40 });
    });

    it('sends an emptied field too, so that the server empties it', () => {
        const emptied = { ...FORM, email: '', phone: ' ', specialty: '', specialPrice: '' };
        // Through JSON, like the real call: a field left undefined never reaches the server.
        const sent = JSON.parse(JSON.stringify(toProfessorInput(emptied)));
        expect(sent).toEqual({
            firstName: 'Amine',
            lastName: 'Ben Salah',
            email: null,
            phone: null,
            specialty: null,
            specialPrice: null,
        });
    });
});
