'use client';

import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';

/** Shown on the entry page instead of the pass catalog when the opening calendar says today is closed. */
export default function EspaceClosedTodayNotice({ note }: Readonly<{ note: string | null }>) {
    const t = useTranslations('espace.enter');
    return (
        <section id="espace-enter-closed" role="status" className="mt-6 rounded-2xl border border-danger-200 bg-danger-25 px-5 py-5">
            <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-50">
                    <Icon name={IconComponentsEnum.clock} size={ESize.md} color="text-danger-600" />
                </span>
                <div className="min-w-0">
                    <h2 className="text-base font-bold text-danger-700">
                        {note ? t('closedTitleWithNote', { note }) : t('closedTitle')}
                    </h2>
                    <p className="mt-1 text-sm text-gray-700">{t('closedBody')}</p>
                    <Link
                        href={Routes.Espace.infos}
                        className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary-600 underline-offset-2 hover:underline"
                    >
                        {t('closedHoursLink')}
                    </Link>
                </div>
            </div>
        </section>
    );
}
