'use client';

import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import OrganismPosPresenceList from '@/components/Organisms/Pos/OrganismPosPresenceList';

export default function PosPresencePage() {
    const t = useTranslations('pos.presence');

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={<OrganismPosPresenceList />}
        />
    );
}
