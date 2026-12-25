'use client';

import { useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Label from '@/components/Primitives/Label/Label';
import { EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { useExistingPage } from '@/hooks/useExistingPage';

/** Pagination for card grids, worded like the shared table's. */
export default function PosPagination({
    page: requestedPage,
    perPage,
    total,
    onChange,
}: Readonly<{ page: number; perPage: number; total: number; onChange: (page: number) => void }>) {
    const t = useTranslations('common');
    const page = useExistingPage(requestedPage, total, perPage, onChange);
    if (total === 0) return null;
    const lastPage = Math.max(Math.ceil(total / perPage), 1);

    return (
        <Div className="flex flex-col items-center gap-3 border-t border-gray-100 pt-3 sm:flex-row sm:justify-between">
            <Label variant={EVariantLabel.hint} color="text-gray-500">
                {t('showingRange', { from: (page - 1) * perPage + 1, to: Math.min(page * perPage, total), total })}
            </Label>
            <nav className="flex items-center gap-2" aria-label={t('paginationAria')}>
                <IconButton
                    id="pos-pagination-prev"
                    icon={IconComponentsEnum.chevronLeft}
                    label={t('previous')}
                    disabled={page <= 1}
                    onClick={() => onChange(page - 1)}
                    iconClassName="rtl:rotate-180"
                    className="size-11 border border-gray-200 sm:size-11"
                />
                <Label variant={EVariantLabel.bodySmall} color="text-gray-700" className="tabular-nums">
                    {t('pageOf', { page, totalPages: lastPage })}
                </Label>
                <IconButton
                    id="pos-pagination-next"
                    icon={IconComponentsEnum.chevronRight}
                    label={t('next')}
                    disabled={page >= lastPage}
                    onClick={() => onChange(page + 1)}
                    iconClassName="rtl:rotate-180"
                    className="size-11 border border-gray-200 sm:size-11"
                />
            </nav>
        </Div>
    );
}
