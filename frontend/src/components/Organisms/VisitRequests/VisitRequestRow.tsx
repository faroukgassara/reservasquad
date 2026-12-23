'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Icon from '@/components/Primitives/Icon/Icon';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { formatAgo, formatDate, formatDateLong, formatMoney, tunisTodayKey } from '@/lib/format';
import { setVisitStatus, VISIT_STATUSES, type VisitRequest, type VisitRequestList, type VisitStatus } from '@/lib/growth-api';
import { Routes } from '@/lib/routes';
import { listText } from '@/lib/visit';
import { phoneText, replyMessage, waitingTooLong, whatsappUrl } from '@/lib/visit-requests';

/** WhatsApp and the phone are links that look like secondary buttons. */
const LINK_BUTTON =
    'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 shadow-xs transition-colors hover:border-gray-300 hover:bg-gray-25 active:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 tablet:min-h-10 tablet:flex-none';

export default function VisitRequestRow({ request, now }: Readonly<{ request: VisitRequest; now: number }>) {
    const t = useTranslations('settings.visits');
    const tSource = useTranslations('settings.visits.source');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const { name, client, bought } = request;

    const move = useMutation({
        mutationFn: (status: VisitStatus) => setVisitStatus(request.id, status),
        // Shown at once: the person at the desk is already on the phone.
        onMutate: async (status) => {
            await queryClient.cancelQueries({ queryKey: ['visit-requests'] });
            const before = queryClient.getQueryData<VisitRequestList>(['visit-requests']);
            queryClient.setQueryData<VisitRequestList>(['visit-requests'], (list) =>
                list && { ...list, requests: list.requests.map((one) => (one.id === request.id ? { ...one, status } : one)) },
            );
            return before;
        },
        onError: (_error, _status, before) => {
            queryClient.setQueryData(['visit-requests'], before);
            openToast(tCommon('error'), t('saveFailed'), { type: EToastType.ERROR });
        },
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: ['visit-requests'] });
            void queryClient.invalidateQueries({ queryKey: ['visits-waiting'] });
        },
    });
    const answered = () => {
        if (request.status === 'NEW') move.mutate('CONTACTED');
    };

    const when = request.wantedOn
        ? listText([formatDateLong(request.wantedOn, locale), request.moment && t(`moment.${request.moment}`)], locale)
        : t('noDay');
    const wants =
        request.kind === 'VISIT'
            ? t('wantsVisit', { when })
            : request.people
              ? t('wantsRoomFor', { people: request.people, when })
              : t('wantsRoom', { when });
    const late = waitingTooLong(request, new Date(now));
    const ago = formatAgo(request.createdAt, now, locale);
    const answeredOn = request.status !== 'NEW' && request.contactedAt ? formatDate(request.contactedAt, locale) : null;

    return (
        <li className="flex flex-col gap-3 px-4 py-4 tablet:px-5 laptop:flex-row laptop:items-center laptop:justify-between laptop:gap-6">
            <div className="min-w-0">
                <p className="flex flex-wrap items-baseline gap-x-3">
                    {client ? (
                        <Link
                            href={Routes.Pos.client(client.id)}
                            className="font-semibold break-words text-gray-900 hover:text-primary-600 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                        >
                            {name}
                        </Link>
                    ) : (
                        <span className="font-semibold break-words text-gray-900">{name}</span>
                    )}
                    <span dir="ltr" className="text-sm text-gray-600 tabular-nums">
                        {phoneText(request.phone)}
                    </span>
                </p>
                <p className="mt-0.5 text-sm text-gray-800">{wants}</p>
                {request.message ? (
                    <p dir="auto" className="mt-1.5 w-fit max-w-prose rounded-xl bg-gray-50 px-3 py-2 text-sm break-words whitespace-pre-line text-gray-800 dark:bg-gray-25">
                        {request.message}
                    </p>
                ) : null}
                <p className="mt-1 text-sm text-gray-600">
                    <span className={late ? 'font-medium text-warning-800' : undefined}>
                        {ago
                            ? t(late ? 'lateAgo' : 'receivedAgo', { ago })
                            : t(late ? 'lateOn' : 'receivedOn', { date: formatDate(request.createdAt, locale) })}
                    </span>
                    {request.source ? <> · {tSource(request.source)}</> : null}
                    {request.profile ? <> · {t(`profile.${request.profile}`)}</> : null}
                    {answeredOn ? (
                        <> · {request.handledBy ? t('answeredBy', { date: answeredOn, name: request.handledBy }) : t('answeredOn', { date: answeredOn })}</>
                    ) : null}
                </p>
                {bought ? (
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-success-700">
                        <Icon name={IconComponentsEnum.checkCircle} size={ESize.sm} color="text-success-700" />
                        {t('bought', { amount: formatMoney(bought.amount) })}
                    </p>
                ) : request.status === 'CAME' ? (
                    <p className="mt-1 text-sm text-gray-600">{t(client ? 'noPurchase' : 'noFile')}</p>
                ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
                {request.whatsapp ? (
                    <a
                        id={`visit-whatsapp-${request.id}`}
                        href={whatsappUrl(request.whatsapp, replyMessage(request, tunisTodayKey()))}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t('writeTo', { name })}
                        onClick={answered}
                        className={LINK_BUTTON}
                    >
                        <Icon name={IconComponentsEnum.whatsapp} size={ESize.sm} color="text-success-600" />
                        WhatsApp
                    </a>
                ) : null}
                <a
                    id={`visit-call-${request.id}`}
                    href={`tel:${request.phone}`}
                    aria-label={t('callName', { name })}
                    onClick={answered}
                    className={LINK_BUTTON}
                >
                    <Icon name={IconComponentsEnum.phone} size={ESize.sm} color="text-gray-600" />
                    {t('call')}
                </a>
                <Dropdown
                    id={`visit-status-${request.id}`}
                    ariaLabel={t('statusOf', { name })}
                    containerClassName="tablet:w-48"
                    options={VISIT_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) }))}
                    value={request.status}
                    disabled={move.isPending}
                    onChange={(status) => move.mutate(status as VisitStatus)}
                />
            </div>
        </li>
    );
}
