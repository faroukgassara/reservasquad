'use client';

import { useState, type UIEvent } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import OrganismClientEspaceQr from '@/components/Organisms/Pos/OrganismClientEspaceQr';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Modal from '@/components/Primitives/Modal/Modal';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { fetchCreditClients } from '@/lib/credit-api';
import { EButtonSize, EButtonType, ESize, EVariantLabel } from '@/Enum/Enum';

/** How close to the bottom (px) the list must be before the next clients are loaded. */
const LOAD_MORE_DISTANCE = 200;

/** Find a client, then show their own QR. */
function ClientQr() {
    const t = useTranslations('pos.studentQr');
    const tClient = useTranslations('pos.client');
    const [search, setSearch] = useState('');
    const [client, setClient] = useState<{ id: string; name: string } | null>(null);
    const debouncedSearch = useDebouncedValue(search.trim(), 250);

    const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useInfiniteQuery({
            queryKey: ['credit-clients', 'student-qr', debouncedSearch],
            queryFn: ({ pageParam }) =>
                fetchCreditClients({ page: pageParam, perPage: 30, search: debouncedSearch || undefined }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) => meta.next ?? undefined,
        });
    // A client added meanwhile shifts the pages: the same one can come back on the next page.
    const clients = [...new Map(data?.pages.flatMap((page) => page.data).map((item) => [item.id, item])).values()];

    const loadMoreNearEnd = (event: UIEvent<HTMLDivElement>) => {
        const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
        if (scrollHeight - scrollTop - clientHeight > LOAD_MORE_DISTANCE) return;
        // After a failed page the retry button takes over, so scrolling does not hammer the server.
        if (hasNextPage && !isFetching && !isFetchNextPageError) void fetchNextPage();
    };

    if (client) {
        return (
            <Div className="flex flex-col gap-4">
                <Label variant={EVariantLabel.body} color="text-gray-900" className="text-center font-semibold">
                    {client.name}
                </Label>
                <OrganismClientEspaceQr clientId={client.id} clientName={client.name} />
                <Button
                    id="pos-student-qr-other"
                    type={EButtonType.tertiary}
                    size={EButtonSize.medium}
                    text={t('otherClient')}
                    onClick={() => setClient(null)}
                    className="w-full"
                />
            </Div>
        );
    }

    return (
        <Div className="flex flex-col gap-3">
            <Input
                id="pos-student-qr-search"
                autoFocus
                leftIcon="search"
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchLabel')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            <div className="max-h-[45dvh] min-h-40 space-y-1 overflow-y-auto" onScroll={loadMoreNearEnd}>
                {isLoading ? (
                    <Div className="flex justify-center py-8">
                        <Spinner size={ESize.lg} color="text-primary-500" />
                    </Div>
                ) : null}
                {isError && !data ? <ErrorState onRetry={() => void refetch()} /> : null}
                {data && clients.length === 0 ? (
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="block py-6 text-center">
                        {tClient('empty')}
                    </Label>
                ) : null}
                {clients.map((item) => {
                    const name = `${item.firstName} ${item.lastName}`.trim();
                    const email = item.email || item.accountEmail;
                    const details = [item.phone, item.cin ? tClient('cinValue', { value: item.cin }) : null]
                        .filter(Boolean)
                        .join(' · ');
                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => setClient({ id: item.id, name })}
                            className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-gray-100 px-3 py-2.5 text-start transition-colors hover:bg-gray-50"
                        >
                            <EspaceAvatar
                                firstName={item.firstName}
                                lastName={item.lastName}
                                imageUrl={item.imageUrl}
                                size="sm"
                            />
                            <Div className="flex min-w-0 flex-1 flex-col">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="truncate font-medium">
                                    {name}
                                </Label>
                                {details ? (
                                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="truncate">
                                        {details}
                                    </Label>
                                ) : null}
                                {email ? (
                                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="truncate">
                                        {email}
                                    </Label>
                                ) : null}
                            </Div>
                        </button>
                    );
                })}
                {isFetchingNextPage ? (
                    <Div className="flex justify-center py-3">
                        <Spinner size={ESize.md} color="text-primary-500" />
                    </Div>
                ) : null}
                {isFetchNextPageError && !isFetchingNextPage ? (
                    <ErrorState onRetry={() => void fetchNextPage()} />
                ) : null}
            </div>
        </Div>
    );
}

/** At the till, for cashiers and admins: the QR that brings a client into their student space. */
export default function PosStudentQrModal() {
    const t = useTranslations('pos.studentQr');

    return (
        <Modal title={t('title')} subTitle={t('subtitle')} canClose canCloseOnClickOutisde>
            <ClientQr />
        </Modal>
    );
}
