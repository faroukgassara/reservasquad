'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import AuditLogView from '@/components/Organisms/History/AuditLogView';
import RecycleBinView from '@/components/Organisms/History/RecycleBinView';
import Div from '@/components/Primitives/Div/Div';
import Tabs from '@/components/Primitives/Tabs/Tabs';

type HistoryTab = 'audit' | 'bin';

/** The audit log and the recycle bin: two views of what happened to the data, on one page. */
export default function HistoryPage() {
    const t = useTranslations('admin.history');
    const [tab, setTab] = useState<HistoryTab>('audit');

    // The address is only readable after hydration.
    useEffect(() => {
        const wanted = new URLSearchParams(window.location.search).get('tab');
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (wanted === 'bin') setTab('bin');
    }, []);

    const changeTab = (value: string) => {
        const next = value === 'bin' ? 'bin' : 'audit';
        setTab(next);
        // Each view keeps its own filters in the address: start the other one clean.
        window.history.replaceState(null, '', `${window.location.pathname}?tab=${next}`);
    };

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={
                <Div className="space-y-4">
                    <Tabs
                        variant="pills"
                        options={[
                            { value: 'audit', label: t('tabAudit') },
                            { value: 'bin', label: t('tabBin') },
                        ]}
                        value={tab}
                        onChange={changeTab}
                    />
                    {tab === 'audit' ? <AuditLogView /> : <RecycleBinView />}
                </Div>
            }
        />
    );
}
