'use client';

import { useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import EspaceOpeningHoursInfo from '@/components/Organisms/Espace/EspaceOpeningHoursInfo';

export default function EspaceInfosPage() {
    const t = useTranslations('espace.infos');
    return (
        <Div className="mx-auto w-full max-w-2xl space-y-4">
            <EspacePageHeader title={t('title')} subtitle={t('subtitle')} />
            <EspaceOpeningHoursInfo />
        </Div>
    );
}
