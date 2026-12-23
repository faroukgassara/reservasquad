'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import SettingsFrame from '@/components/Organisms/Settings/SettingsFrame';
import VisitRequestRow from '@/components/Organisms/VisitRequests/VisitRequestRow';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import FigureRow from '@/components/Primitives/FigureRow/FigureRow';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import { EButtonType } from '@/Enum/Enum';
import { formatMoney } from '@/lib/format';
import { fetchVisitRequests } from '@/lib/growth-api';
import { REQUEST_GROUPS, requestsIn, visitFigures, type RequestGroup } from '@/lib/visit-requests';

const PAGE_SIZE = 20;

export default function VisitRequestsPage() {
    const t = useTranslations('settings.visits');
    const [group, setGroup] = useState<RequestGroup>('NEW');
    /** The lines of the list as it was opened: a line that changes state stays until the list is changed. */
    const [opened, setOpened] = useState<string[] | null>(null);
    const [shown, setShown] = useState(PAGE_SIZE);

    const { data, isError, refetch, dataUpdatedAt } = useQuery({
        queryKey: ['visit-requests'],
        queryFn: fetchVisitRequests,
        refetchInterval: 60_000,
    });
    if (data && opened === null) setOpened(requestsIn(group, data.requests).map((request) => request.id));

    const requests = data?.requests ?? [];
    const rows = requestsIn(group, requests, opened ?? []);
    const figures = visitFigures(requests);

    const change = (next: RequestGroup) => {
        setGroup(next);
        setOpened(requestsIn(next, requests).map((request) => request.id));
        setShown(PAGE_SIZE);
    };

    const list = !data ? (
        <div className="space-y-px overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-28 w-full rounded-none" />
            ))}
        </div>
    ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-gray-200 bg-white px-6 py-10 text-center text-sm text-gray-600">
            {t(`empty.${group}`)}
        </p>
    ) : (
        <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
            {rows.slice(0, shown).map((request) => (
                <VisitRequestRow key={request.id} request={request} now={dataUpdatedAt} />
            ))}
        </ul>
    );

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            mainSection={
                <SettingsFrame>
                    {isError && !data ? (
                        <ErrorState onRetry={() => void refetch()} />
                    ) : (
                        <section aria-label={t('title')} className="space-y-3">
                            {data && !data.ready ? (
                                <div className="rounded-2xl border border-gray-200 bg-white px-6 py-8">
                                    <h2 className="text-base font-semibold text-gray-900">{t('notReady.title')}</h2>
                                    <p className="mt-1 max-w-prose text-sm text-gray-600">{t('notReady.body')}</p>
                                    <p className="mt-3 max-w-prose text-sm text-gray-600">
                                        {t.rich('notReady.setUp', {
                                            command: () => (
                                                <code dir="ltr" className="rounded-md bg-gray-100 px-1.5 py-0.5 text-gray-900">
                                                    npx prisma migrate deploy
                                                </code>
                                            ),
                                        })}
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <Tabs
                                        variant="pills"
                                        options={REQUEST_GROUPS.map((value) => ({
                                            value,
                                            label: t(`tabs.${value}`, { count: requestsIn(value, requests).length }),
                                        }))}
                                        value={group}
                                        onChange={(value) => change(value as RequestGroup)}
                                    />

                                    {group === 'CLOSED' && requests.length > 0 ? (
                                        <FigureRow
                                            figures={[
                                                { label: t('figures.requests'), value: String(figures.requests) },
                                                { label: t('figures.came'), value: String(figures.came) },
                                                { label: t('figures.customers'), value: String(figures.customers) },
                                                { label: t('figures.spent'), value: formatMoney(figures.spent) },
                                            ]}
                                        />
                                    ) : null}

                                    {list}

                                    {rows.length > shown ? (
                                        <div className="flex justify-center">
                                            <Button
                                                id="visits-more"
                                                type={EButtonType.secondary}
                                                text={t('more')}
                                                onClick={() => setShown((count) => count + PAGE_SIZE)}
                                            />
                                        </div>
                                    ) : null}
                                </>
                            )}
                        </section>
                    )}
                </SettingsFrame>
            }
        />
    );
}
