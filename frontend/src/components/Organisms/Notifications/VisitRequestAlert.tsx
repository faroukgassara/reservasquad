'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useToast } from '@/contexts/ToastContext';
import { EToastType } from '@/Enum/Enum';
import { useWaitingVisits } from '@/hooks/useWaitingVisits';
import { useRouter } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

/** Rings when somebody asks to come: their request is not in the bell. Renders nothing. */
export default function VisitRequestAlert() {
    const t = useTranslations('notifications');
    const { openToast } = useToast();
    const router = useRouter();
    const queryClient = useQueryClient();
    const { ready, waiting, newest } = useWaitingVisits();
    /** Undefined until the first look: what was already there does not ring. */
    const known = useRef<string | null>(undefined);

    useEffect(() => {
        if (!ready) return;
        if (known.current !== undefined && newest !== known.current && waiting > 0) {
            void queryClient.invalidateQueries({ queryKey: ['visit-requests'] });
            openToast(t('visitRequestTitle'), t('visitRequestBody'), {
                type: EToastType.INFO,
                duration: false,
                onClickToast: () => router.push(Routes.Settings.visits),
            });
        }
        known.current = newest;
    }, [ready, waiting, newest, openToast, queryClient, router, t]);

    return null;
}
