import { describe, expect, it } from 'vitest';
import { moduleForPath, moduleItemsForRole, modulesForRole } from './navigation';
import { isRouteAllowed } from './route-access';
import { Routes } from './routes';

const context = (role: string) => ({ role }) as Parameters<typeof isRouteAllowed>[1];

describe('modules', () => {
    it.each(['ADMIN', 'USER'])('%s can open every page that the menu shows', (role) => {
        for (const entry of modulesForRole(role)) {
            const items = moduleItemsForRole(entry, role);
            const pages = [entry.homeHref, ...items.map((item) => item.href), ...items.flatMap((item) => item.children ?? []).map((child) => child.href)];
            expect(pages.filter((page) => !isRouteAllowed(page, context(role)))).toEqual([]);
            expect(pages.map((page) => moduleForPath(page)?.id)).toEqual(pages.map(() => entry.id));
        }
    });

    it('keeps the visit requests in the settings, for the admin only', () => {
        const page = Routes.Settings.visits;
        expect(moduleForPath(page)?.id).toBe('admin');
        expect(isRouteAllowed(page, context('ADMIN'))).toBe(true);
        for (const role of ['USER', 'PROFESSOR', 'STUDENT']) {
            expect(isRouteAllowed(page, context(role))).toBe(false);
        }
    });
});
