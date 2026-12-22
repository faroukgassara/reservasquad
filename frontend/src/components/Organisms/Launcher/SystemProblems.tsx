'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { EVariantLabel } from '@/Enum/Enum';
import { formatDate } from '@/lib/format';
import { fetchSystemStatus } from '@/lib/system-status';

/** Shown to admins only when the server needs something: jobs that are off, a backup that is missing. */
export default function SystemProblems() {
    const t = useTranslations('launcher.system');
    const locale = useLocale();
    const { data } = useQuery({ queryKey: ['system-status'], queryFn: fetchSystemStatus });
    if (!data?.problems.length) return null;

    const lastBackup = data.lastBackupAt
        ? formatDate(data.lastBackupAt, locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
          })
        : null;

    return (
        <Div role="status" className="flex flex-col gap-2 rounded-xl border border-warning-200 bg-warning-50 p-4">
            <Label variant={EVariantLabel.body} color="text-gray-900" className="font-semibold">
                {t('title')}
            </Label>
            <ul className="flex list-disc flex-col gap-1 ps-5 text-sm text-gray-700">
                {data.problems.map((problem) => (
                    <li key={problem}>
                        {problem === 'backupLate' && lastBackup ? t('backupLateSince', { date: lastBackup }) : t(problem)}
                    </li>
                ))}
            </ul>
        </Div>
    );
}
