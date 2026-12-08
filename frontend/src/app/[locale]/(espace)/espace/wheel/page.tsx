'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, motion, useReducedMotion, type AnimationPlaybackControls } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import EspaceCelebration from '@/components/Organisms/Espace/EspaceCelebration';
import EspaceWheelDisc from '@/components/Organisms/Espace/EspaceWheelDisc';
import { useWheelCountdown, WHEEL_QUERY_KEY } from '@/components/Organisms/Espace/espaceWheel';
import { useFormatPoints } from '@/components/Organisms/Espace/espacePoints';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { fetchWheelState, spinWheel, type WheelSpinResult, type WheelState } from '@/lib/wheel-api';

/** Degrees per second while waiting for the draw. */
const SPEED = 900;
const SPIN_UP_SECONDS = 0.2;
const FULL_TURNS = 3;
const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Ease-in-quad: ends at 1.47x its average speed, so it hands over to the cruise without a jolt. */
const EASE_SPIN_UP = [0.55, 0.085, 0.68, 0.53] as const;
/** Ease-out-cubic: starts at 2.84x its average speed, which sets how long braking takes. */
const EASE_BRAKE = [0.215, 0.61, 0.355, 1] as const;
const brakeSeconds = (degrees: number) => (2.84 * degrees) / SPEED;

export default function EspaceWheelPage() {
    const t = useTranslations('espace.wheel');
    const tCommon = useTranslations('common');
    const formatPoints = useFormatPoints();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const reduceMotion = useReducedMotion();
    const [spinning, setSpinning] = useState(false);
    const [result, setResult] = useState<WheelSpinResult | null>(null);
    const [burst, setBurst] = useState(0);
    /** A paid spin waits for a yes; free spins go straight away. */
    const [confirming, setConfirming] = useState(false);

    const rotor = useRef<HTMLDivElement>(null);
    const pointer = useRef<HTMLDivElement>(null);
    const angle = useRef(0);
    const passed = useRef(0);
    const lean = useRef(0);
    const motionControls = useRef<AnimationPlaybackControls | null>(null);

    const { data: state, isLoading, error, refetch } = useQuery({
        queryKey: WHEEL_QUERY_KEY,
        queryFn: fetchWheelState,
    });
    const countdown = useWheelCountdown(state?.nextFreeAt ?? null, () => void refetch());

    useEffect(() => () => motionControls.current?.stop(), []);

    /** Turns the wheel, and flicks the pointer each time a slice edge passes under it. */
    const turn = (next: number, sliceAngle: number) => {
        angle.current = next;
        if (rotor.current) rotor.current.style.transform = `rotate(${next}deg)`;
        const slice = Math.floor(next / sliceAngle);
        lean.current = slice !== passed.current ? -24 : (lean.current ?? 0) * 0.8;
        passed.current = slice;
        if (pointer.current) pointer.current.style.transform = `rotate(${lean.current}deg)`;
    };

    const glide = async (
        to: number,
        sliceAngle: number,
        duration: number,
        ease: readonly [number, number, number, number],
    ) => {
        motionControls.current = animate(angle.current ?? 0, to, {
            duration,
            ease,
            onUpdate: (value) => turn(value, sliceAngle),
        });
        await motionControls.current;
    };

    /** Keeps turning at a steady speed until stopped. */
    const cruise = (sliceAngle: number) => {
        const from = angle.current ?? 0;
        motionControls.current = animate(from, from + SPEED * 60, {
            duration: 60,
            ease: 'linear',
            onUpdate: (value) => turn(value, sliceAngle),
        });
    };

    const spin = async (pay: boolean, slices: WheelState['slices']) => {
        const sliceAngle = 360 / slices.length;
        setSpinning(true);
        setResult(null);

        const request = spinWheel(pay);
        // The failure is handled below; this only stops it being reported while the wheel spins up.
        request.catch(() => undefined);
        // Turn on the tap itself: the server only decides where the wheel stops.
        if (!reduceMotion) {
            const speedUp = (SPEED * SPIN_UP_SECONDS) / 1.47;
            await glide((angle.current ?? 0) + speedUp, sliceAngle, SPIN_UP_SECONDS, EASE_SPIN_UP);
            cruise(sliceAngle);
        }

        let drawn: WheelSpinResult;
        try {
            drawn = await request;
        } catch (failure) {
            motionControls.current?.stop();
            if (!reduceMotion) await glide((angle.current ?? 0) + 240, sliceAngle, brakeSeconds(240), EASE_BRAKE);
            setSpinning(false);
            openToast(t('title'), (failure as Error).message, { type: EToastType.ERROR });
            void refetch();
            return;
        }

        motionControls.current?.stop();
        const index = drawn.state.slices.findIndex((slice) => slice.key === drawn.sliceKey);
        if (index >= 0) {
            const from = angle.current ?? 0;
            // Stop anywhere well inside the slice rather than always dead centre.
            const offset = (Math.random() - 0.5) * sliceAngle * 0.5;
            const target = 360 - (index + 0.5) * sliceAngle + offset;
            const landing = from + FULL_TURNS * 360 + ((((target - from) % 360) + 360) % 360);
            if (reduceMotion) {
                turn(landing, sliceAngle);
            } else {
                await glide(landing + 5, sliceAngle, brakeSeconds(landing + 5 - from), EASE_BRAKE);
                await glide(landing, sliceAngle, 0.35, EASE_IN_OUT);
            }
        }
        if (pointer.current) pointer.current.style.transform = 'rotate(0deg)';

        // The prize, balance and spins left appear only once the wheel has stopped.
        setSpinning(false);
        setResult(drawn);
        if (drawn.kind !== 'nothing') setBurst((count) => count + 1);
        queryClient.setQueryData<WheelState>(WHEEL_QUERY_KEY, drawn.state);
        void queryClient.invalidateQueries({ queryKey: ['student-me'] });
        void queryClient.invalidateQueries({ queryKey: ['student-points-history'] });
    };

    if (isLoading) {
        return (
            <Div className="flex justify-center py-16">
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    const free = (state?.freeSpinsLeft ?? 0) > 0;
    const affordable = !!state && state.balance >= state.spinCost;

    const prizeHint = (spun: WheelSpinResult) => {
        if (spun.kind === 'points') return t('wonPoints', { points: formatPoints(spun.points ?? 0) });
        if (spun.kind === 'buvette') return t('wonBuvette');
        if (spun.kind === 'pass') return t('wonPass');
        return t('lostHint');
    };

    let buttonText = '';
    if (state) {
        if (spinning) buttonText = t('spinning');
        else if (free) buttonText = t('spinFree', { count: state.freeSpinsLeft });
        else buttonText = t('spinPaid', { points: formatPoints(state.spinCost) });
    }

    return (
        <Div className="mx-auto flex w-full max-w-md flex-col gap-3">
            <Link href={Routes.Espace.index} className="inline-flex min-h-11 w-fit items-center gap-1.5">
                <span aria-hidden="true" className="rtl:rotate-180">
                    ←
                </span>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-600" className="font-semibold">
                    {t('back')}
                </Label>
            </Link>

            {error || !state || !state.enabled ? (
                <Div className="rounded-2xl border border-gray-200 bg-white px-4 py-10 text-center">
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                        {error ? (error as Error).message : t('closed')}
                    </Label>
                </Div>
            ) : (
                <section className="flex flex-col items-center gap-5 overflow-hidden rounded-3xl bg-[radial-gradient(120%_70%_at_50%_30%,#3a47a0_0%,#1b2257_55%,#10153a_100%)] px-5 pb-5 pt-5">
                    <div className="flex w-full items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h1 className="text-2xl font-extrabold text-[#fff]">{t('title')}</h1>
                            <p className="text-sm text-[#c9d0f5]">{t('tagline')}</p>
                        </div>
                        <span className="shrink-0 rounded-full border border-[#ffc53d] px-3 py-1 text-sm font-bold tabular-nums text-[#ffd56b]">
                            {t('balance', { points: formatPoints(state.balance) })}
                        </span>
                    </div>

                    <div className="w-full max-w-80 pt-2">
                        <EspaceWheelDisc
                            slices={state.slices}
                            rotorRef={rotor}
                            pointerRef={pointer}
                            winnerKey={result?.sliceKey}
                            spinning={spinning}
                        />
                    </div>

                    {/* One fixed-height strip: the spins left, then the prize, so nothing jumps. */}
                    <div aria-live="polite" className="flex min-h-20 w-full items-center justify-center">
                        {result ? (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: 0.25, ease: EASE_OUT }}
                                className={`w-full rounded-2xl px-4 py-3 text-center ${
                                    result.kind === 'nothing' ? 'bg-[rgb(255_255_255/0.1)]' : 'bg-[#ffc53d]'
                                }`}
                            >
                                <p
                                    className={`text-xl font-extrabold ${result.kind === 'nothing' ? 'text-[#fff]' : 'text-[#3a2600]'}`}
                                >
                                    {result.label}
                                </p>
                                <p className={`text-sm ${result.kind === 'nothing' ? 'text-[#c9d0f5]' : 'text-[#3a2600]'}`}>
                                    {prizeHint(result)}
                                </p>
                            </motion.div>
                        ) : (
                            <div className="flex flex-col items-center gap-2">
                                {state.freeSpins > 0 && state.freeSpins <= 10 ? (
                                    <div className="flex gap-1.5" aria-hidden="true">
                                        {Array.from({ length: state.freeSpins }, (_, index) => (
                                            <span
                                                key={index}
                                                className={`size-2.5 rounded-full ${
                                                    index < state.freeSpinsLeft ? 'bg-[#ffc53d]' : 'bg-[rgb(255_255_255/0.2)]'
                                                }`}
                                            />
                                        ))}
                                    </div>
                                ) : null}
                                <p className="text-sm text-[#c9d0f5]">
                                    {free ? t('homeFree', { count: state.freeSpinsLeft }) : t('noFree')}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="flex w-full flex-col items-center gap-2">
                        {!free && countdown && !spinning ? (
                            <p className="text-center text-sm tabular-nums text-[#c9d0f5]">
                                {t('nextFree', { time: countdown })}
                            </p>
                        ) : null}
                        <button
                            type="button"
                            id="espace-wheel-spin"
                            disabled={spinning || (!free && !affordable)}
                            onClick={() => (free ? void spin(false, state.slices) : setConfirming(true))}
                            className="min-h-13 w-full rounded-2xl bg-[#ffc53d] px-4 text-base font-extrabold text-[#3a2600] shadow-[0_4px_0_#b57d00] transition-[transform,box-shadow] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffd56b] enabled:active:translate-y-1 enabled:active:shadow-[0_0_0_#b57d00] disabled:opacity-55"
                        >
                            {buttonText}
                        </button>
                        {!free && !affordable ? <p className="text-xs text-[#c9d0f5]">{t('notEnough')}</p> : null}
                    </div>
                </section>
            )}

            {confirming && state ? (
                <ConfirmationModal
                    overlay
                    icon={IconComponentsEnum.star}
                    iconBgColor="bg-warning-50"
                    iconColor="text-warning-700"
                    title={t('confirmTitle')}
                    description={t('confirmBody', {
                        points: formatPoints(state.spinCost),
                        rest: formatPoints(state.balance - state.spinCost),
                    })}
                    cancelBtnText={tCommon('cancel')}
                    submitBtnText={t('confirmAction')}
                    onCancel={() => setConfirming(false)}
                    onSubmit={() => {
                        setConfirming(false);
                        void spin(true, state.slices);
                    }}
                />
            ) : null}

            <EspaceCelebration burst={burst} />
        </Div>
    );
}
