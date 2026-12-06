'use client';

import { useTranslations } from 'next-intl';
import OrganismPosPresenceList from '@/components/Organisms/Pos/OrganismPosPresenceList';
import { DrawerScrollContent } from '@/components/Primitives/DrawerLayout/DrawerLayout';
import Modal from '@/components/Primitives/Modal/Modal';

export default function PosPresenceModal() {
    const t = useTranslations('pos.presence');

    return (
        <Modal
            title={t('title')}
            subTitle={t('subtitle')}
            canClose
            canCloseOnClickOutisde
            isDrawer
            className="sm:w-[min(96vw,960px)]"
        >
            <DrawerScrollContent>
                <OrganismPosPresenceList />
            </DrawerScrollContent>
        </Modal>
    );
}
