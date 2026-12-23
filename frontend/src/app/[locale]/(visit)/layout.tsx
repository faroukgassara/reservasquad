import type { ReactNode } from 'react';
import RouteTexts from '@/components/providers/RouteTexts';

/** Apart from the other public pages: it is opened on phones by people who only have the link, so it carries few texts. */
export default function VisitLayout({ children, params }: Readonly<{ children: ReactNode; params: Promise<{ locale: string }> }>) {
    return (
        <RouteTexts params={params} parts={['visit.form', 'visit.hero', 'visit.message', 'visit.sources']}>
            {children}
        </RouteTexts>
    );
}
