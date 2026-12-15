'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useLocale, useTranslations } from 'next-intl';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { ProgressBar } from '@/components/Organisms/Espace/EspaceProgress';
import { EspaceYearEndSnowCap } from '@/components/Organisms/Espace/EspaceYearEnd';
import { passClosingTime } from '@/components/Organisms/Espace/espacePasses';
import { EVariantLabel } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { saveOfflinePass } from '@/lib/espace-device';
import type { StudentMe } from '@/lib/student-api';
import { Routes } from '@/lib/routes';
import { dayFirstLocale } from '@/lib/date-utils';

const DAY_MS = 86_400_000;

/** The member pass as a tear-off ticket: details on one stub, the door QR on the other. */
export default function EspacePassTicket({
    profile,
    subscription,
    nextPass,
    canRenew,
}: Readonly<{
    profile: StudentMe['profile'];
    subscription: NonNullable<StudentMe['subscription']>;
    nextPass: StudentMe['nextPass'];
    canRenew: boolean;
}>) {
    const t = useTranslations('espace');
    const locale = useLocale();
    // Kept with the URL it was drawn from, so a stale image never shows for a new card.
    const [qr, setQr] = useState<{ source: string; dataUrl: string } | null>(null);
    // Read the clock once on mount so render stays pure.
    const [now] = useState(() => Date.now());

    // Short Digipos payload — full cardUrl is too dense / AZERTY-hostile for till scanners.
    const qrPayload = subscription.cardToken ? `BS-CARD:${subscription.cardToken}` : null;
    const qrCode = qr && qr.source === qrPayload ? qr.dataUrl : null;

    useEffect(() => {
        if (!qrPayload) return;
        let cancelled = false;
        import('qrcode')
            .then((mod) => {
                const QRCode = mod.default || mod;
                return QRCode.toDataURL(qrPayload, {
                    width: 512,
                    margin: 2,
                    errorCorrectionLevel: 'H',
                });
            })
            .then((dataUrl) => {
                if (!cancelled) setQr({ source: qrPayload, dataUrl });
            })
            .catch(() => {
                if (!cancelled) setQr(null);
            });
        return () => {
            cancelled = true;
        };
    }, [qrPayload]);

    const start = new Date(subscription.startDate).getTime();
    const end = new Date(subscription.endDate).getTime();
    const totalDays = Math.max(1, Math.round((end - start) / DAY_MS));
    const daysLeft = Math.max(0, Math.ceil((end - now) / DAY_MS));
    const dateOptions = { day: 'numeric', month: 'short' } as const;
    const startLabel = new Date(subscription.startDate).toLocaleDateString(dayFirstLocale(locale), dateOptions);
    const endLabel = new Date(subscription.endDate).toLocaleDateString(dayFirstLocale(locale), dateOptions);

    const lengthOf = (pass: { duration: number; unit: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' }) =>
        pass.duration && pass.unit
            ? t('passes.duration', { count: pass.duration, unit: t(`passes.unit${pass.unit}`) })
            : t('passes.dayPass');
    const durationLabel = lengthOf(subscription);

    const fullName = `${profile.firstName} ${profile.lastName}`.trim();
    const plan = `${subscription.productName} · ${durationLabel}`;

    // Kept on the device so the door QR still opens without a connection (public/offline.html).
    useEffect(() => {
        if (!qrCode) return;
        saveOfflinePass({ name: fullName, plan, endDate: subscription.endDate, closesAt: subscription.closesAt, qr: qrCode, lang: locale });
    }, [qrCode, fullName, plan, subscription.endDate, subscription.closesAt, locale]);

    return (
        <motion.section
            aria-label={t('home.passLabel')}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex h-full flex-col overflow-hidden rounded-2xl bg-primary-500"
        >
            <span
                aria-hidden
                className="pointer-events-none absolute -end-24 -top-28 size-72 rounded-full border-[12px] border-accent-500/15"
            />
            <span
                aria-hidden
                className="pointer-events-none absolute -bottom-32 -start-16 size-64 rounded-full bg-primary-400/35"
            />

            <EspaceYearEndSnowCap />

            <Div className="relative grid flex-1 tablet:grid-cols-[minmax(0,1fr)_auto]">
                {/* QR stub first on phones: at the door it is the only thing the student needs. */}
                <Div className="relative order-first flex flex-col items-center justify-center gap-3 border-b border-dashed border-white/25 px-5 pb-6 pt-6 tablet:order-last tablet:border-b-0 tablet:border-s tablet:px-7 tablet:py-8">
                    <span
                        aria-hidden
                        className="absolute -bottom-3 -start-3 size-6 rounded-full bg-gray-25 tablet:-top-3 tablet:bottom-auto"
                    />
                    <span
                        aria-hidden
                        className="absolute -bottom-3 -end-3 size-6 rounded-full bg-gray-25 tablet:-start-3 tablet:end-auto"
                    />
                    {/* Literal white: a QR needs its light quiet zone in dark mode too. */}
                    <Div className="flex aspect-square w-full max-w-56 items-center justify-center rounded-2xl bg-[#fff] p-3 tablet:size-44 tablet:max-w-none xl:size-52">
                        {qrCode ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={qrCode} alt={t('home.qrAlt')} className="size-full" />
                        ) : (
                            <span className="px-3 text-center text-sm font-medium text-[#4b5266]">
                                {t('home.noQr')}
                            </span>
                        )}
                    </Div>
                    <Label
                        variant={EVariantLabel.caption}
                        color="text-primary-100"
                        className="block max-w-56 text-center"
                    >
                        {t('home.qrHint')}
                    </Label>
                </Div>

                <Div className="flex min-w-0 flex-col px-5 py-6 tablet:px-7 tablet:py-8">
                    <Div className="flex flex-wrap items-center justify-between gap-2">
                        <Label variant={EVariantLabel.caption} color="text-primary-100">
                            {t('home.passLabel')}
                        </Label>
                        <Div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white/10 py-1 pe-3 ps-2.5">
                            <span aria-hidden className="size-2 shrink-0 rounded-full bg-success-400" />
                            <Label variant={EVariantLabel.caption} color="text-white" className="whitespace-nowrap">
                                {t('home.passActive')}
                            </Label>
                        </Div>
                    </Div>

                    <Label as="p" variant={EVariantLabel.h4} color="text-white" className="mt-3 block">
                        {fullName}
                    </Label>
                    <Label variant={EVariantLabel.bodySmall} color="text-primary-100" className="mt-1 block">
                        {plan}
                    </Label>

                    <Div className="mt-auto pt-8">
                        <Div className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <Label as="p" variant={EVariantLabel.h5} color="text-white" className="whitespace-nowrap tabular-nums">
                                {subscription.closesAt
                                    ? t('home.endsAt', { time: passClosingTime(subscription.closesAt) })
                                    : t('home.daysLeft', { count: daysLeft })}
                            </Label>
                            <Label
                                variant={EVariantLabel.caption}
                                color="text-primary-100"
                                className="whitespace-nowrap tabular-nums"
                            >
                                {t('home.passLength', { count: totalDays })}
                            </Label>
                        </Div>
                        <ProgressBar
                            value={totalDays - daysLeft}
                            max={totalDays}
                            trackClassName="bg-white/15"
                            barClassName="bg-(--espace-gold)"
                            className="mt-2.5"
                            label={t('home.passLabel')}
                        />
                        <Div className="mt-2 flex justify-between gap-3">
                            <Label variant={EVariantLabel.caption} color="text-primary-100" className="tabular-nums">
                                {startLabel}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-primary-100" className="tabular-nums">
                                {endLabel}
                            </Label>
                        </Div>
                        {canRenew ? (
                            <Link
                                id="espace-home-renew"
                                href={Routes.Espace.enter}
                                className="ds-btn mt-5 flex min-h-11 items-center justify-center rounded-xl bg-[#fff] px-4 py-2 text-sm font-semibold text-[#1d2a6b] transition-colors hover:bg-[#eef0fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                            >
                                {t('home.renew')}
                            </Link>
                        ) : null}
                        {nextPass ? (
                            <Label variant={EVariantLabel.bodySmall} color="text-white" className="mt-4 block">
                                {t('home.nextPass', {
                                    duration: lengthOf(nextPass),
                                    date: new Date(nextPass.startDate).toLocaleDateString(dayFirstLocale(locale), dateOptions),
                                })}
                            </Label>
                        ) : null}
                    </Div>
                </Div>
            </Div>
        </motion.section>
    );
}
