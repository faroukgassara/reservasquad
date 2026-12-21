'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import FeedbackStatusPill from '@/components/Organisms/Feedback/FeedbackStatusPill';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType, EVariantLabel } from '@/Enum/Enum';
import {
    createFeedback,
    FEEDBACK_CATEGORIES,
    FEEDBACK_LOCATIONS,
    FEEDBACK_MESSAGE_MAX,
    FeedbackRequestError,
    fetchMyFeedback,
    type FeedbackCategory,
    type FeedbackLocation,
} from '@/lib/feedback-api';
import { dayFirstLocale } from '@/lib/date-utils';

const NO_LOCATION = '';

export default function EspaceSignalerPage() {
    const t = useTranslations('espace.feedback');
    const tCategory = useTranslations('feedback.category');
    const tLocation = useTranslations('feedback.location');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const { openToast } = useToast();
    const queryClient = useQueryClient();

    const [category, setCategory] = useState<FeedbackCategory | null>(null);
    const [location, setLocation] = useState<FeedbackLocation | typeof NO_LOCATION>(NO_LOCATION);
    const [message, setMessage] = useState('');
    const [confidential, setConfidential] = useState(false);
    const [showErrors, setShowErrors] = useState(false);

    const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['student-feedback'], queryFn: fetchMyFeedback });

    const messageRequired = category === 'OTHER';
    const categoryMissing = category === null;
    const messageMissing = messageRequired && !message.trim();

    const sendMutation = useMutation({
        mutationFn: createFeedback,
        onSuccess: () => {
            openToast(t('sentTitle'), t('sentBody'), { type: EToastType.SUCCESS });
            setCategory(null);
            setLocation(NO_LOCATION);
            setMessage('');
            setConfidential(false);
            setShowErrors(false);
            void queryClient.invalidateQueries({ queryKey: ['student-feedback'] });
        },
        onError: (error) => {
            const status = error instanceof FeedbackRequestError ? error.status : 0;
            const body = status === 409 ? t('duplicate') : status === 429 ? t('tooMany') : t('sendFailed');
            openToast(tCommon('error'), body, { type: EToastType.ERROR });
        },
    });

    const submit = () => {
        setShowErrors(true);
        if (!category || messageMissing) return;
        sendMutation.mutate({
            category,
            message: message.trim() || undefined,
            location: location || undefined,
            anonymous: confidential,
        });
    };

    const locationOptions = [
        { value: NO_LOCATION, label: t('roomNone') },
        ...FEEDBACK_LOCATIONS.map((value) => ({ value, label: tLocation(value) })),
    ];

    const dateFormat = new Intl.DateTimeFormat(dayFirstLocale(locale), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });

    return (
        <Div className="mx-auto w-full max-w-3xl">
            <EspacePageHeader title={t('title')} subtitle={t('subtitle')} />

            <Div className="mt-5 rounded-2xl border border-gray-200 bg-white p-5 tablet:p-6">
                <fieldset>
                    <legend>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold">
                            {t('categoryLabel')}
                        </Label>
                    </legend>
                    <Div role="radiogroup" aria-label={t('categoryLabel')} className="mt-3 grid grid-cols-2 gap-2 tablet:grid-cols-3">
                        {FEEDBACK_CATEGORIES.map((value) => {
                            const selected = category === value;
                            return (
                                <button
                                    key={value}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    id={`espace-feedback-category-${value.toLowerCase()}`}
                                    onClick={() => setCategory(value)}
                                    className={twMerge(
                                        'min-h-12 cursor-pointer rounded-xl border px-3 py-2 text-start text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500',
                                        selected
                                            ? 'border-primary-500 bg-primary-50 text-primary-700'
                                            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
                                    )}
                                >
                                    {tCategory(value)}
                                </button>
                            );
                        })}
                    </Div>
                    {showErrors && categoryMissing ? (
                        <Label variant={EVariantLabel.caption} color="text-danger-600" className="mt-2 block">
                            {t('categoryRequired')}
                        </Label>
                    ) : null}
                </fieldset>

                <Div className="mt-5 grid gap-4">
                    <Dropdown
                        label={t('roomLabel')}
                        options={locationOptions}
                        value={location}
                        onChange={(value) => setLocation(String(value) as FeedbackLocation | typeof NO_LOCATION)}
                    />

                    <Div>
                        <Input
                            id="espace-feedback-message"
                            label={messageRequired ? t('messageLabelRequired') : t('messageLabel')}
                            placeholder={t('messagePlaceholder')}
                            isTextArea
                            rows={4}
                            value={message}
                            onChange={(e) => setMessage(e.target.value.slice(0, FEEDBACK_MESSAGE_MAX))}
                        />
                        {showErrors && messageMissing ? (
                            <Label variant={EVariantLabel.caption} color="text-danger-600" className="mt-1 block">
                                {t('messageRequired')}
                            </Label>
                        ) : null}
                    </Div>


                    <Div className="flex items-start gap-3 rounded-xl bg-gray-50 p-3">
                        <Toggle
                            id="espace-feedback-confidential"
                            label={t('confidentialLabel')}
                            checked={confidential}
                            onChange={setConfidential}
                        />
                        <label htmlFor="espace-feedback-confidential" className="min-w-0 cursor-pointer">
                            <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="block font-medium">
                                {t('confidentialLabel')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                                {t('confidentialHint')}
                            </Label>
                        </label>
                    </Div>
                </Div>

                <Button
                    id="espace-feedback-send"
                    type={EButtonType.primary}
                    text={t('send')}
                    isLoading={sendMutation.isPending}
                    loadingText={t('sending')}
                    className="mt-5 w-full justify-center tablet:w-auto"
                    onClick={submit}
                />
            </Div>

            <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="mt-8 block">
                {t('mineTitle')}
            </Label>

            <Div className="mt-3 flex flex-col gap-3">
                {isLoading ? (
                    <>
                        <Skeleton className="h-20 w-full rounded-2xl" />
                        <Skeleton className="h-20 w-full rounded-2xl" />
                    </>
                ) : isError && !data ? (
                    <ErrorState onRetry={() => void refetch()} />
                ) : !data?.items.length ? (
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="block">
                        {t('mineEmpty')}
                    </Label>
                ) : (
                    data.items.map((item) => (
                        <Div key={item.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                            <Div className="flex flex-wrap items-center justify-between gap-2">
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-900" className="font-semibold">
                                    {item.location ? `${tCategory(item.category)} · ${tLocation(item.location)}` : tCategory(item.category)}
                                </Label>
                                <FeedbackStatusPill status={item.status} />
                            </Div>
                            <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-0.5 block">
                                {item.anonymous
                                    ? `${dateFormat.format(new Date(item.createdAt))} · ${t('confidentialTag')}`
                                    : dateFormat.format(new Date(item.createdAt))}
                            </Label>
                            {item.message ? (
                                <Label
                                    variant={EVariantLabel.bodySmall}
                                    color="text-gray-700"
                                    className="mt-2 block whitespace-pre-line break-words"
                                >
                                    {item.message}
                                </Label>
                            ) : null}
                            {item.staffReply ? (
                                <Div className="mt-3 rounded-xl bg-primary-25 px-3 py-2">
                                    <Label variant={EVariantLabel.caption} color="text-primary-700" className="block font-semibold">
                                        {t('staffReply')}
                                    </Label>
                                    <Label
                                        variant={EVariantLabel.bodySmall}
                                        color="text-gray-800"
                                        className="block whitespace-pre-line break-words"
                                    >
                                        {item.staffReply}
                                    </Label>
                                </Div>
                            ) : null}
                        </Div>
                    ))
                )}
            </Div>
        </Div>
    );
}
