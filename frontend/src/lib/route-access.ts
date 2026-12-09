import { IAccessPolicy, IAuthzContext, canAccess } from './authz';
import { Routes } from './routes';

interface IRoutePolicy {
    route: string;
    policy: IAccessPolicy;
}

/** Path-based access policies. Most admin pages use in-page `useAuthorization` instead. */
export const ROUTE_POLICIES: IRoutePolicy[] = [
    { route: Routes.TeacherSpace.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.Reservations.reports, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.DailyIncome.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.Users.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.StudentSpace.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.History.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.AuditLog.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.Feedback.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.RecycleBin.index, policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.Settings.index, policy: { anyRoles: ['ADMIN'] } },
    { route: '/caisse/sessions', policy: { anyRoles: ['ADMIN'] } },
    { route: '/caisse/sales', policy: { anyRoles: ['ADMIN'] } },
    { route: '/caisse/invoices', policy: { anyRoles: ['ADMIN'] } },
    { route: '/caisse/products', policy: { anyRoles: ['ADMIN'] } },
    { route: '/caisse/categories', policy: { anyRoles: ['ADMIN'] } },
    { route: '/caisse/analytics', policy: { anyRoles: ['ADMIN'] } },
    { route: Routes.Portal.index, policy: { anyRoles: ['PROFESSOR'] } },
    // Students + staff (preview / support) may open the student space.
    { route: Routes.Espace.index, policy: { anyRoles: ['STUDENT', 'ADMIN', 'USER'] } },
];

const isUnder = (path: string, route: string) => path === route || path.startsWith(`${route}/`);

const isEspaceAppPath = (path: string) =>
    isUnder(path, Routes.Espace.index) &&
    !isUnder(path, Routes.Espace.register) &&
    !(path === '/espace/join' || path.startsWith('/espace/join/'));

export const isRouteAllowed = (path: string, context: IAuthzContext): boolean => {
    // Professors only ever see their portal.
    if (context.role === 'PROFESSOR') {
        return isUnder(path, Routes.Portal.index);
    }

    // Students are locked to the student space (not launcher / caisse / reservations).
    if (context.role === 'STUDENT') {
        return isEspaceAppPath(path);
    }

    const matchedPolicy = ROUTE_POLICIES.find((entry) => isUnder(path, entry.route));

    if (!matchedPolicy) {
        return true;
    }

    return canAccess(context, matchedPolicy.policy);
};
