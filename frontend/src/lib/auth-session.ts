import { getSession, signOut } from 'next-auth/react';
import { Routes } from '@/lib/routes';
import { forgetSession, sharedSession } from '@/lib/shared-session';

let isSigningOut = false;

function loginPathForRole(role?: string | null) {
    if (role === 'STUDENT') return Routes.Espace.login;
    // Session already gone (no role to read): a student-space page still means the student login.
    if (!role && typeof window !== 'undefined' && /^\/(?:(?:en|fr|ar)\/)?espace(?:\/|$)/.test(window.location.pathname)) {
        return Routes.Espace.login;
    }
    return Routes.Login;
}

export async function forceSignOut(callbackUrl?: string): Promise<void> {
    if (isSigningOut || typeof window === 'undefined') {
        return;
    }

    isSigningOut = true;
    try {
        const session = callbackUrl ? null : await getSession();
        const target = callbackUrl ?? loginPathForRole(session?.user?.role);
        await signOut({ callbackUrl: target });
    } finally {
        isSigningOut = false;
    }
}

/**
 * Refetch session (triggers NextAuth JWT refresh). Signs out only if the refresh was refused;
 * if the server could not be reached, keeps the session and reports that a retry is pointless.
 */
export async function refreshSessionOrSignOut(): Promise<boolean> {
    forgetSession();
    const session = await sharedSession();

    if (!session?.accessToken || session.error === 'RefreshAccessTokenError') {
        await forceSignOut();
        return false;
    }

    return !session.refreshPending;
}

export function hasAuthorizationHeader(
    headers: { Authorization?: unknown; authorization?: unknown } | undefined,
): boolean {
    if (!headers) {
        return false;
    }

    const authorization = headers.Authorization ?? headers.authorization;
    return typeof authorization === 'string' && authorization.length > 0;
}
