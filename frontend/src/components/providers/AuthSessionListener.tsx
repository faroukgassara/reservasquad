'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { forceSignOut } from '@/lib/auth-session';
import { Routes } from '@/lib/routes';

export default function AuthSessionListener() {
    const { data: session, status } = useSession();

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
