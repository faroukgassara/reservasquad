'use client';

import { useTranslations } from 'next-intl';
import OrganismClientEspaceQr from '@/components/Organisms/Pos/OrganismClientEspaceQr';
import Modal from '@/components/Primitives/Modal/Modal';

interface PosClientEspaceQrModalProps {
    clientId: string;
    clientName: string;
}

export default function PosClientEspaceQrModal({
    clientId,
    clientName,
}: Readonly<PosClientEspaceQrModalProps>) {
    const t = useTranslations('pos.clients.espaceQr');

    return (
        <Modal title={t('title')} subTitle={t('subtitle', { name: clientName })} canClose canCloseOnClickOutisde>
            <OrganismClientEspaceQr clientId={clientId} clientName={clientName} />
        </Modal>
    );
}
