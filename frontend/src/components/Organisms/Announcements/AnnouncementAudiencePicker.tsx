'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { fetchAnnouncementAudience } from '@/lib/announcement-api';

/** A client in the picker; devices is shown when known (push audiences). */
export interface PickerClient {
    id: string;
    name: string;
    phone: string | null;
    devices?: number;
}

export const ANNOUNCEMENT_AUDIENCE_QUERY_KEY = 'announcement-audience';
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Pick clients by name or phone. By default it lists clients who can receive a notification
 * (Annonces); pass fetchClients + queryKeyPrefix to search another audience.
 */
export default function AnnouncementAudiencePicker<T extends PickerClient>({
    selected,
    onChange,
    fetchClients = fetchAnnouncementAudience as unknown as (search: string) => Promise<{ clients: T[] }>,
    queryKeyPrefix = ANNOUNCEMENT_AUDIENCE_QUERY_KEY,
    emptyText,
}: Readonly<{
    selected: T[];
    onChange: (next: T[]) => void;
    fetchClients?: (search: string) => Promise<{ clients: T[] }>;
    queryKeyPrefix?: string;
    /** Shown when the search finds nobody (default: no reachable client). */
    emptyText?: string;
}>) {
    const t = useTranslations('announcements');
    const [search, setSearch] = useState('');
    const [debounced, setDebounced] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(search.trim()), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [search]);

    const { data, isLoading } = useQuery({
        queryKey: [queryKeyPrefix, debounced],
        queryFn: () => fetchClients(debounced),
    });

    const selectedIds = new Set(selected.map((client) => client.id));
    const toggle = (client: T) =>
        onChange(selectedIds.has(client.id) ? selected.filter((c) => c.id !== client.id) : [...selected, client]);

    return (
        <div className="space-y-3">
            {selected.length > 0 ? (
                <div>
                    <p className="mb-1.5 text-xs font-medium text-gray-500">{t('selectedCount', { count: selected.length })}</p>
                    <div className="flex flex-wrap gap-1.5">
                        {selected.map((client) => (
                            <span
                                key={client.id}
                                className="inline-flex items-center gap-1 rounded-full bg-primary-50 py-1 pe-1 ps-3 text-xs font-medium text-primary-700"
                            >
                                {client.name}
                                <button
                                    type="button"
                                    onClick={() => toggle(client)}
                                    aria-label={t('remove', { name: client.name })}
                                    className="flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-primary-100"
                                >
                                    <Icon name={IconComponentsEnum.close} size={ESize.xs} color="text-primary-700" />
                                </button>
                            </span>
                        ))}
                    </div>
                </div>
            ) : null}

            <Input
                id="announcement-client-search"
                placeholder={t('searchPlaceholder')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
            />

            <div className="max-h-64 overflow-y-auto rounded-xl border border-gray-100">
                {isLoading ? (
                    <div className="space-y-2 p-3">
                        <Skeleton className="h-8 w-full rounded-lg" />
                        <Skeleton className="h-8 w-full rounded-lg" />
                    </div>
                ) : !data?.clients.length ? (
                    <p className="p-4 text-center text-sm text-gray-500">{emptyText ?? t('searchEmpty')}</p>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {data.clients.map((client) => {
                            const checked = selectedIds.has(client.id);
                            return (
                                <li key={client.id}>
                                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-gray-50">
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggle(client)}
                                            className="size-4 accent-primary-500"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-gray-900">{client.name}</span>
                                            {client.phone ? (
                                                <span className="block text-xs text-gray-500">{client.phone}</span>
                                            ) : null}
                                        </span>
                                        {client.devices !== undefined ? (
                                            <span className="shrink-0 text-xs text-gray-500">
                                                {t('devices', { count: client.devices })}
                                            </span>
                                        ) : null}
                                    </label>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}
