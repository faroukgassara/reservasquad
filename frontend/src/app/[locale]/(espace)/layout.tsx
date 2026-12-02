import type { Viewport } from 'next';
import EspaceShell from '@/components/Organisms/Espace/EspaceShell';

// App name, iOS home-screen and theme color come from the locale layout; the student space
// also draws under the notch (its bottom nav pads itself with the safe-area insets).
export const viewport: Viewport = {
    themeColor: '#253165',
    viewportFit: 'cover',
};

export default function EspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return <EspaceShell>{children}</EspaceShell>;
}
