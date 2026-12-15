import type { ReactNode } from 'react';
import RouteTexts from '@/components/providers/RouteTexts';
import PosShell from './PosShell';

export default function PosLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts
            params={params}
            parts={['sidebar', 'notifications', 'feedback', 'pos', 'admin.credits']}
        >
            <PosShell>{children}</PosShell>
        </RouteTexts>
    );
}
