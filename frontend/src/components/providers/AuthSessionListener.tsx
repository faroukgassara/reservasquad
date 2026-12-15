'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { forceSignOut } from '@/lib/auth-session';
import { Routes } from '@/lib/routes';
import { forgetSession } from '@/lib/shared-session';

export default function AuthSessionListener() {
    const { data: session, status } = useSession();

    const userId = session?.user?.id ?? null;
    const lastUserId = useRef<string | null>(null);

    // Signed out, or someone else signed in (maybe in another tab): the token in hand is the wrong one.
    useEffect(() => {
        if (status === 'loading') return;
        if (lastUserId.current !== null && lastUserId.current !== userId) forgetSession();
        lastUserId.current = userId;
    }, [userId, status]);

    useEffect(() => {
        if (status !== 'authenticated') {
            return;
        }

        if (session?.error === 'RefreshAccessTokenError') {
            const loginPath = session.user?.role === 'STUDENT' ? Routes.Espace.login : Routes.Login;
            void forceSignOut(loginPath);
        }
    }, [session?.error, session?.user?.role, status]);

    return null;
}
