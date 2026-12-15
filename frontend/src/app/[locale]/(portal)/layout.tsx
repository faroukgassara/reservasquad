import type { ReactNode } from 'react';
import RouteTexts from '@/components/providers/RouteTexts';
import PortalShell from './PortalShell';

export default function PortalLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts
            params={params}
            parts={['sidebar', 'notifications', 'feedback', 'portal']}
        >
            <PortalShell>{children}</PortalShell>
        </RouteTexts>
    );
}
