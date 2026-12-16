import type { ReactNode } from 'react';
import RouteTexts from '@/components/providers/RouteTexts';

export default function PublicLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts
            params={params}
            parts={[
                'espace.login',
                'espace.register',
                'espace.join',
                'espace.referral',
                'espace.enter',
                'espace.enterPrint',
                'espace.reviewPoster',
                'espace.passes',
                'espace.profil',
                'espace.nav',
                'menu',
                'newsletterUnsubscribe',
            ]}
        >
            {children}
        </RouteTexts>
    );
}
