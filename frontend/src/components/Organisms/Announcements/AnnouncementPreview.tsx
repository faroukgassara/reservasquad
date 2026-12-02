'use client';

import { useTranslations } from 'next-intl';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';

/** How the announcement looks in a phone's notification list, updated as the admin types. */
export default function AnnouncementPreview({ title, body }: Readonly<{ title: string; body: string }>) {
    const t = useTranslations('announcements');
    const shownTitle = title.trim() || t('previewTitle');
    const shownBody = body.trim() || t('previewBody');

    return (
        <div className="rounded-3xl bg-gray-100 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('preview')}</p>
            <div className="flex items-start gap-3 rounded-2xl bg-white p-3 shadow-sm">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-500">
                    <Icon name={IconComponentsEnum.bell} size={ESize.sm} color="text-white" className="text-[#fff]" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-xs font-medium text-gray-500">{t('previewApp')}</span>
                        <span className="shrink-0 text-[11px] text-gray-400">{t('previewNow')}</span>
                    </div>
                    <p className={`break-words text-sm font-semibold ${title.trim() ? 'text-gray-900' : 'text-gray-400'}`}>
                        {shownTitle}
                    </p>
                    <p className={`line-clamp-4 break-words text-sm ${body.trim() ? 'text-gray-700' : 'text-gray-400'}`}>
                        {shownBody}
                    </p>
                </div>
            </div>
        </div>
    );
}
