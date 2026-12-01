import { getSession } from 'next-auth/react';
import { homePathForRole } from '@/lib/routes';

/** Wait until NextAuth has written the JWT cookie after credentials sign-in. */
export async function waitForSessionRole(maxAttempts = 20): Promise<string | null | undefined> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const session = await getSession();
        const role = session?.user?.role;
        if (role) return role;
        await new Promise((resolve) => setTimeout(resolve, 75));
    }
    const session = await getSession();
    return session?.user?.role;
}

/**
 * Full navigation so middleware reads the fresh session.
 * Falls back to `/` (server redirect via homePathForRole) if the role is not ready yet.
 */
export function navigateHomeForRole(role?: string | null): void {
    if (typeof window === 'undefined') return;
    if (role) {
        window.location.assign(homePathForRole(role));
        return;
    }
    window.location.assign('/');
}
