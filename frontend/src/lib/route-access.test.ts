import { describe, expect, it } from 'vitest';
import { isRouteAllowed } from './route-access';
import { homePathForRole, safeEspaceEnterCallback } from './routes';

describe('who can open which page', () => {
    it('keeps students in the student space', () => {
        expect(isRouteAllowed('/espace/buvette', { role: 'STUDENT' })).toBe(true);
        for (const path of ['/home', '/caisse', '/calendar', '/settings', '/portal']) {
            expect(isRouteAllowed(path, { role: 'STUDENT' }), path).toBe(false);
        }
    });

    it('keeps professors in their portal', () => {
        expect(isRouteAllowed('/portal/book', { role: 'PROFESSOR' })).toBe(true);
        expect(isRouteAllowed('/caisse', { role: 'PROFESSOR' })).toBe(false);
        expect(isRouteAllowed('/espace', { role: 'PROFESSOR' })).toBe(false);
    });

    it('lets staff use the till but not the admin pages', () => {
        expect(isRouteAllowed('/caisse/register', { role: 'USER' })).toBe(true);
        for (const path of ['/caisse/sales/42', '/caisse/analytics', '/users', '/settings/notifications', '/daily-income']) {
            expect(isRouteAllowed(path, { role: 'USER' }), path).toBe(false);
            expect(isRouteAllowed(path, { role: 'ADMIN' }), path).toBe(true);
        }
    });

    it('does not take a longer name for the same page', () => {
        expect(isRouteAllowed('/portal-help', { role: 'PROFESSOR' })).toBe(false);
        expect(isRouteAllowed('/users-guide', { role: 'USER' })).toBe(true);
    });

    it('sends each role to its own home', () => {
        expect(['ADMIN', 'USER', 'PROFESSOR', 'STUDENT'].map(homePathForRole)).toEqual(['/home', '/home', '/portal', '/espace']);
    });

    it('only returns to the entrance page after a sign-in', () => {
        expect(safeEspaceEnterCallback('/espace/enter/abc')).toBe('/espace/enter/abc');
        for (const url of ['https://evil.example', '//evil.example', '/caisse', '/espace/entered', '', null]) {
            expect(safeEspaceEnterCallback(url)).toBeNull();
        }
    });
});
