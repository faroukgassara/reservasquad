'use client';

import { useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import ProtectedRoute from '@/components/ProtectedRoute';
import EspaceBottomNav from '@/components/Organisms/Espace/EspaceBottomNav';
import EspaceHeader from '@/components/Organisms/Espace/EspaceHeader';
import EspaceSideNav from '@/components/Organisms/Espace/EspaceSideNav';
import { initPwa } from '@/lib/pwa';

export default function EspaceShell({ children }: Readonly<{ children: React.ReactNode }>) {
    useEffect(() => {
        initPwa();
    }, []);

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
                    </div>
                </div>
            </MotionConfig>
        </ProtectedRoute>
    );
}
