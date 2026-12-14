'use client';

import { useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { syncPushSubscription } from '@/lib/push-notifications';
import ProtectedRoute from '@/components/ProtectedRoute';
import EspaceBottomNav from '@/components/Organisms/Espace/EspaceBottomNav';
import EspaceHeader from '@/components/Organisms/Espace/EspaceHeader';
import EspaceMessagePopup from '@/components/Organisms/Espace/EspaceMessagePopup';
import EspaceNotificationListener from '@/components/Organisms/Espace/EspaceNotificationListener';
import EspaceSideNav from '@/components/Organisms/Espace/EspaceSideNav';

// The service worker and install prompt are set up app-wide by PwaInit (RouteProviders).
export default function EspaceShell({ children }: Readonly<{ children: React.ReactNode }>) {
    const { status } = useSession();

    // Phone already allowed notifications: re-attach it to whoever is signed in, without a prompt.
    useEffect(() => {
        if (status === 'authenticated') void syncPushSubscription();
    }, [status]);

    return (
        <ProtectedRoute>
            <MotionConfig reducedMotion="user">
                <div className="min-h-dvh bg-gray-25 laptop:flex">
                    <EspaceSideNav />

                    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
                        <EspaceHeader />
                        <main className="flex flex-1 flex-col px-4 pb-28 pt-5 tablet:px-8 laptop:px-10 laptop:pb-10 laptop:pt-8 xl:px-14">
                            {children}
                        </main>
                        <div className="fixed inset-x-0 bottom-0 z-20 laptop:hidden">
                            <EspaceBottomNav />
                        </div>
                        <EspaceMessagePopup />
                        <EspaceNotificationListener />
                    </div>
                </div>
            </MotionConfig>
        </ProtectedRoute>
    );
}
