import type { ReactNode } from 'react';
import RouteTexts from '@/components/providers/RouteTexts';
import LauncherShell from './LauncherShell';

export default function LauncherLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts
            params={params}
            parts={['sidebar', 'notifications', 'feedback', 'launcher']}
        >
            <LauncherShell>{children}</LauncherShell>
        </RouteTexts>
    );
}
