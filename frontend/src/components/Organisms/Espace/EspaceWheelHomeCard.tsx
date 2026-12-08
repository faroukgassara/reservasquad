'use client';

import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import EspaceWheelDisc from '@/components/Organisms/Espace/EspaceWheelDisc';
import { useWheelCountdown, WHEEL_QUERY_KEY } from '@/components/Organisms/Espace/espaceWheel';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { fetchWheelState } from '@/lib/wheel-api';

/** Home entry to the wheel. Shows nothing while the wheel is off or unavailable. */
export default function EspaceWheelHomeCard() {
    const t = useTranslations('espace.wheel');
    const formatPoints = useFormatPoints();
    const { data, refetch } = useQuery({ queryKey: WHEEL_QUERY_KEY, queryFn: fetchWheelState, retry: false });
    const countdown = useWheelCountdown(data?.nextFreeAt ?? null, () => void refetch());

    if (!data?.enabled) return null;

    const free = data.freeSpinsLeft > 0;
    let detail = t('spinPaid', { points: formatPoints(data.spinCost) });
    if (free) detail = t('homeFree', { count: data.freeSpinsLeft });
    else if (countdown) detail = t('nextFree', { time: countdown });

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
            className="mt-5"
        >
            <Link
                href={Routes.Espace.wheel}
                id="espace-home-wheel"
                className="flex items-center gap-4 overflow-hidden rounded-2xl bg-[#1b2257] px-4 py-3.5 transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 active:scale-[0.98] tablet:px-5"
            >
                <span className="w-16 shrink-0">
                    <EspaceWheelDisc slices={data.slices} compact />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold text-[#fff]">{t('title')}</span>
                    <span className={`block text-sm tabular-nums ${free ? 'text-[#ffd56b]' : 'text-[#c9d0f5]'}`}>
                        {detail}
                    </span>
                </span>
                <span className="shrink-0 rounded-full bg-[#ffc53d] px-4 py-2 text-sm font-bold text-[#3a2600]">
                    {t('play')}
                </span>
            </Link>
        </motion.div>
    );
}
