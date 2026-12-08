'use client';

import { useTranslations } from 'next-intl';
import OrganismPosMembershipList from '@/components/Organisms/Pos/OrganismPosMembershipList';
import { DrawerScrollContent } from '@/components/Primitives/DrawerLayout/DrawerLayout';
import Modal from '@/components/Primitives/Modal/Modal';

export default function PosMembershipsModal() {
    const t = useTranslations('pos.memberships');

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
                <OrganismPosMembershipList />
            </DrawerScrollContent>
        </Modal>
    );
}
