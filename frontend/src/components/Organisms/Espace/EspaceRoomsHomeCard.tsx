'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { fetchStudentRooms, STUDENT_ROOMS_QUERY_KEY } from '@/lib/student-api';
import { useRoomFormat } from './espaceRooms';

/** Home entry to the rooms, with my next booking. Shows nothing while no room is open to students. */
export default function EspaceRoomsHomeCard() {
    const t = useTranslations('espace.rooms');
    const { day, range } = useRoomFormat();
    const { data, dataUpdatedAt } = useQuery({
        queryKey: STUDENT_ROOMS_QUERY_KEY,
        queryFn: fetchStudentRooms,
        retry: false,
    });
    if (!data || (data.rooms.length === 0 && data.bookings.length === 0)) return null;

    const next = data.bookings.find((booking) => new Date(booking.endAt).getTime() > dataUpdatedAt);

    return (
        <Link
            href={Routes.Espace.rooms}
            id="espace-home-rooms"
            className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
        >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-25">
                <Icon name={IconComponentsEnum.users} size={ESize.sm} color="text-primary-600" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900">{t('title')}</span>
                {next ? (
                    <span className="block text-xs font-medium text-primary-700">
                        {next.room.name} · {day(next.startAt)} ·{' '}
                        <bdi className="whitespace-nowrap tabular-nums">{range(next.startAt, next.endAt)}</bdi>
                    </span>
                ) : (
                    <span className="block text-xs text-gray-500">{t('homeBody')}</span>
                )}
            </span>
            <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-400" className="rtl:rotate-180" />
        </Link>
    );
}
