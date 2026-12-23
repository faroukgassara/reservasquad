import { describe, expect, it } from 'vitest';
import { signedOutHome, spaceOfRole } from './routes';

describe('where a signed-out browser starts', () => {
    it('shows newcomers who we are', () => {
        expect(signedOutHome(undefined)).toBe('/visite');
        expect(signedOutHome('something else')).toBe('/visite');
    });

    it('brings back a browser that already had an account to its own login', () => {
        expect(signedOutHome('student')).toBe('/espace/login');
        expect(signedOutHome('team')).toBe('/login');
    });

    it('remembers which login each account uses', () => {
        expect(spaceOfRole('STUDENT')).toBe('student');
        expect(['ADMIN', 'USER', 'PROFESSOR'].map(spaceOfRole)).toEqual(['team', 'team', 'team']);
        expect(spaceOfRole(undefined)).toBeNull();
    });
});
