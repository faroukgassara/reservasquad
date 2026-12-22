'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format';
import { Routes } from '@/lib/routes';
import { fetchStudentEnter } from '@/lib/student-api';

/** Home entry to the night supplement, once the Demi-journée (JOUR) stopped at 15:00. */
export default function EspaceNightCard() {
    const t = useTranslations('espace.enter');
    const { data } = useQuery({
        queryKey: ['student-enter'],
        queryFn: fetchStudentEnter,
        retry: false,
    });
    const night = data?.nightSupplement;
    const requested = data?.todayApplication?.isNightSupplement ? data.todayApplication : null;

    let detail: string;
    if (requested) detail = requested.claimTokenUsed ? t('scannedBody') : t('nightShowQr');
    else if (night?.pass) detail = `${night.pass.name} · ${formatMoney(night.pass.price)}`;
    else return null;

    return (
        <Link
            href={Routes.Espace.enter}
            id="espace-home-night"
            className="flex min-h-11 items-center gap-3 rounded-2xl border border-primary-100 bg-primary-25 px-4 py-3.5 transition-colors hover:bg-primary-50 tablet:px-5"
        >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-500">
                <Icon name={IconComponentsEnum.moon} size={ESize.md} color="text-white" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-gray-900">{t('nightTitle')}</span>
                <span className="block text-sm text-gray-600">{detail}</span>
            </span>
            <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-500" className="shrink-0 rtl:rotate-180" />
        </Link>
    );
}
