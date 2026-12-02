'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { formatMoney } from '@/lib/money';
import { fetchStudentCredit, STUDENT_CREDIT_QUERY_KEY, type StudentCredit } from '@/lib/student-api';

type CreditLine = StudentCredit['credits'][number];

function LineStatus({ line }: Readonly<{ line: CreditLine }>) {
    const t = useTranslations('espace.credit');
    if (line.remaining <= 0) {
        return (
            <span className="inline-flex shrink-0 items-center rounded-full bg-success-50 px-2.5 py-0.5 text-xs font-semibold text-success-700">
                {t('statusPaid')}
            </span>
        );
    }
    if (line.paid > 0) {
        return (
            <span className="inline-flex shrink-0 items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-xs font-semibold text-warning-700">
                {t('statusPartial')}
            </span>
        );
    }
    return (
        <span className="inline-flex shrink-0 items-center rounded-full bg-danger-50 px-2.5 py-0.5 text-xs font-semibold text-danger-700">
            {t('statusUnpaid')}
        </span>
    );
}

export default function EspaceCreditPage() {
    const t = useTranslations('espace.credit');
    const locale = useLocale();
    const { data, isLoading, isError } = useQuery({ queryKey: STUDENT_CREDIT_QUERY_KEY, queryFn: fetchStudentCredit });

    const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
    const formatDate = (value: string) => dateFormat.format(new Date(value));
    const owes = (data?.remaining ?? 0) > 0;

    return (
        <Div className="mx-auto w-full max-w-3xl">
            <Label variant={EVariantLabel.h3} color="text-gray-900" className="block">
                {t('title')}
            </Label>
            <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                {t('subtitle')}
            </Label>

            {isLoading ? (
                <Div className="mt-5 space-y-3">
                    <Skeleton className="h-32 w-full rounded-2xl" />
                    <Skeleton className="h-20 w-full rounded-2xl" />
                </Div>
            ) : isError || !data ? (
                <Div className="mt-5 rounded-2xl border border-gray-200 bg-white p-6 text-center">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                        {t('loadFailed')}
                    </Label>
                </Div>
            ) : data.credits.length === 0 ? (
                <Div className="mt-5 rounded-2xl border border-gray-200 bg-white p-6 text-center">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                        {t('empty')}
                    </Label>
                </Div>
            ) : (
                <>
                    <Div className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 tablet:p-6">
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block font-medium">
                            {t('remaining')}
                        </Label>
                        <span
                            className={`mt-1 block text-3xl font-bold tabular-nums ${owes ? 'text-danger-600' : 'text-success-700'}`}
                        >
                            {formatMoney(data.remaining)}
                        </span>
                        <Div className="mt-4 grid grid-cols-2 gap-3">
                            <Div className="rounded-xl bg-gray-50 px-3 py-2.5">
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {t('total')}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold tabular-nums">
                                    {formatMoney(data.totalCredit)}
                                </Label>
                            </Div>
                            <Div className="rounded-xl bg-gray-50 px-3 py-2.5">
                                <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                    {t('paid')}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-semibold tabular-nums">
                                    {formatMoney(data.totalPaid)}
                                </Label>
                            </Div>
                        </Div>
                        <Div className="mt-4 flex items-start gap-2 rounded-xl bg-primary-25 px-3 py-2.5">
                            <Icon name={IconComponentsEnum.info} size={ESize.sm} color="text-primary-600" className="mt-0.5 shrink-0" />
                            <Label variant={EVariantLabel.caption} color="text-primary-700" className="block">
                                {t('readOnlyHint')}
                            </Label>
                        </Div>
                    </Div>

                    <Label variant={EVariantLabel.h6} color="text-gray-900" className="mt-8 block">
                        {t('linesTitle', { count: data.credits.length })}
                    </Label>

                    <ul className="mt-3 flex flex-col gap-3">
                        {data.credits.map((line) => (
                            <li key={line.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                                <Div className="flex items-start justify-between gap-3">
                                    <Div className="min-w-0">
                                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block break-words font-semibold">
                                            {line.quantity && line.quantity !== 1
                                                ? `${line.label ?? t('lineFallback')} × ${line.quantity}`
                                                : (line.label ?? t('lineFallback'))}
                                        </Label>
                                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                            {formatDate(line.date)}
                                        </Label>
                                    </Div>
                                    <Div className="flex shrink-0 flex-col items-end gap-1">
                                        <span className="text-sm font-semibold text-gray-900 tabular-nums">{formatMoney(line.amount)}</span>
                                        <LineStatus line={line} />
                                    </Div>
                                </Div>

                                {line.payments.length > 0 ? (
                                    <Div className="mt-3 space-y-1 border-t border-gray-100 pt-3">
                                        {line.payments.map((payment) => (
                                            <Div key={payment.id} className="flex items-center justify-between gap-3">
                                                <Label variant={EVariantLabel.caption} color="text-gray-500">
                                                    {t('paymentOn', { date: formatDate(payment.date) })}
                                                </Label>
                                                <span className="text-xs font-medium text-success-700 tabular-nums">
                                                    {`− ${formatMoney(payment.amount)}`}
                                                </span>
                                            </Div>
                                        ))}
                                        {line.remaining > 0 ? (
                                            <Div className="flex items-center justify-between gap-3">
                                                <Label variant={EVariantLabel.caption} color="text-gray-700" className="font-semibold">
                                                    {t('lineRemaining')}
                                                </Label>
                                                <span className="text-xs font-semibold text-danger-600 tabular-nums">
                                                    {formatMoney(line.remaining)}
                                                </span>
                                            </Div>
                                        ) : null}
                                    </Div>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </Div>
    );
}
