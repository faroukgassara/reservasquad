import type { Metadata, Viewport } from 'next';
import EspaceShell from '@/components/Organisms/Espace/EspaceShell';

export const metadata: Metadata = {
    applicationName: 'Biblio Squad',
    appleWebApp: { capable: true, title: 'Biblio Squad', statusBarStyle: 'default' },
    icons: { apple: '/icons/apple-touch-icon.png' },
    formatDetection: { telephone: false },
};

export const viewport: Viewport = {
    themeColor: '#253165',
    viewportFit: 'cover',
};

export default function EspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return <EspaceShell>{children}</EspaceShell>;
}
