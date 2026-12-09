'use client';

import { useSession } from 'next-auth/react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useEffect, ReactNode } from 'react';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { ESize } from '@/Enum/Enum';
import { forceSignOut } from '@/lib/auth-session';
import { Routes } from '@/lib/routes';

interface ProtectedRouteProps {
    children: ReactNode;
}

export default function ProtectedRoute({ children }: Readonly<ProtectedRouteProps>) {
    const { data: session, status } = useSession();
    const router = useRouter();
    // Decide by where the user is, not by role: with no session there is no role to read,
    // and a signed-out student must still land on the student login.
    const pathname = usePathname();
    const inEspace = pathname === Routes.Espace.index || pathname.startsWith(`${Routes.Espace.index}/`);
    const loginPath = inEspace || session?.user?.role === 'STUDENT' ? Routes.Espace.login : Routes.Login;

    useEffect(() => {
        if (status === 'loading') return;

        if (!session) {
            // Offline the session cannot be read, which is not a sign-out: keep the page (and the offline pass).
            if (typeof navigator !== 'undefined' && !navigator.onLine) return;
            router.replace(loginPath);
            return;
        }

        if (session.error === 'RefreshAccessTokenError') {
            void forceSignOut(loginPath);
        }
    }, [session, status, router, loginPath]);

    if (status === 'loading') {
        return (
            <div className="flex min-h-dvh items-center justify-center" aria-busy>
                <Spinner color="text-primary-500" size={ESize.lg} />
            </div>
        );
    }
    if (!session || session.error === 'RefreshAccessTokenError') {
        return null;
    }

    return <>{children}</>;
}
