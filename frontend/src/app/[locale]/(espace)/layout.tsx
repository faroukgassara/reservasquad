import type { ReactNode } from 'react';
import type { Viewport } from 'next';
import RouteTexts from '@/components/providers/RouteTexts';
import EspaceShell from '@/components/Organisms/Espace/EspaceShell';

// App name, iOS home-screen and theme color come from the locale layout; the student space
// also draws under the notch (its bottom nav pads itself with the safe-area insets).
export const viewport: Viewport = {
    themeColor: '#253165',
    viewportFit: 'cover',
};

export default function EspaceLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts params={params} parts={['espace', 'feedback']}>
            <EspaceShell>{children}</EspaceShell>
        </RouteTexts>
    );
}
