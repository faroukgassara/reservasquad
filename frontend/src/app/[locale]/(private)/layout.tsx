import type { ReactNode } from 'react';
import RouteTexts from '@/components/providers/RouteTexts';
import PrivateShell from './PrivateShell';

export default function PrivateLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts
            params={params}
            parts={[
                'sidebar',
                'notifications',
                'feedback',
                'dashboard',
                'admin',
                'pos',
                'settings',
                'status',
                'reports',
                'announcements',
                'inAppMessages',
                'phoneExport',
                'teacherSpace',
                'espace.stories',
                'espace.push',
            ]}
        >
            <PrivateShell>{children}</PrivateShell>
        </RouteTexts>
    );
}
