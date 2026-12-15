'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Button from '@/components/Primitives/Button/Button';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Input from '@/components/Primitives/Input/Input';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { EButtonSize, EButtonType, EInputSize, ESize } from '@/Enum/Enum';
import {
    SCHEDULE_COLOR_CLASSES,
    SCHEDULE_COLORS,
    type ScheduleColor,
    type ScheduleInput,
    type TimeRange,
    type WeekHours,
} from '@/lib/opening-calendar-api';

const MAX_RANGES = 4;
const DEFAULT_RANGE: TimeRange = { opens: '08:00', closes: '20:00' };
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
/** 2024-01-01 was a Monday. */
const MONDAY = new Date(2024, 0, 1);

const TIME_INPUT =
    'h-9 w-16 rounded-lg border border-gray-200 bg-white px-1 text-center text-sm font-medium tabular-nums text-gray-800 focus:border-primary-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500';
const LINK_BUTTON =
    'inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary-700 hover:bg-primary-25 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent';

/** Reads 24-hour time as typed: "8" → "08:00", "830" → "08:30", "22h" → "22:00". Unreadable input is kept so the check can point at it. */
export function normalizeTime(raw: string): string {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 0 || digits.length > 4) return raw.trim();
    const hours = digits.length <= 2 ? digits : digits.slice(0, -2);
    const minutes = digits.length <= 2 ? '00' : digits.slice(-2);
    if (Number(hours) > 23 || Number(minutes) > 59) return raw.trim();
    return `${hours.padStart(2, '0')}:${minutes}`;
}

/** 24-hour text field: the browser's time input follows the device locale and may show AM/PM. */
function TimeField({ label, value, onChange }: Readonly<{ label: string; value: string; onChange: (value: string) => void }>) {
    return (
        <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            placeholder="08:00"
            aria-label={label}
            className={TIME_INPUT}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={(e) => onChange(normalizeTime(e.target.value))}
        />
    );
}

export const cloneWeek = (week: WeekHours): WeekHours => week.map((day) => day.map((range) => ({ ...range })));

export function useWeekdayName() {
    const locale = useLocale();
    return (weekday: number) =>
        new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(
            new Date(MONDAY.getFullYear(), MONDAY.getMonth(), MONDAY.getDate() + weekday),
        );
}

/** One block per weekday: open/closed switch, then its time ranges. Built to fit a narrow column. */
function WeekEditor({ idPrefix, week, onChange }: Readonly<{ idPrefix: string; week: WeekHours; onChange: (week: WeekHours) => void }>) {
    const t = useTranslations('settings.hours');
    const dayName = useWeekdayName();
    const setDay = (weekday: number, ranges: TimeRange[]) => {
        const next = cloneWeek(week);
        next[weekday] = ranges;
        onChange(next);
    };

    return (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
            {week.map((ranges, weekday) => {
                const open = ranges.length > 0;
                return (
                    <li key={weekday} className="space-y-2 px-3 py-2.5">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium capitalize text-gray-900">{dayName(weekday)}</span>
                            <div className="flex items-center gap-2">
                                {open ? null : <span className="text-xs font-medium text-gray-500">{t('closed')}</span>}
                                <Toggle
                                    id={`${idPrefix}-day-${weekday}`}
                                    label={dayName(weekday)}
                                    checked={open}
                                    onChange={(checked) => setDay(weekday, checked ? [{ ...DEFAULT_RANGE }] : [])}
                                />
                            </div>
                        </div>
                        {open ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                                {ranges.map((range, index) => (
                                    <div key={index} dir="ltr" className="flex items-center gap-1 rounded-xl bg-gray-50 p-1">
                                        <TimeField
                                            label={t('opens')}
                                            value={range.opens}
                                            onChange={(opens) => setDay(weekday, ranges.map((r, i) => (i === index ? { ...r, opens } : r)))}
                                        />
                                        <span aria-hidden className="text-gray-400">
                                            –
                                        </span>
                                        <TimeField
                                            label={t('closes')}
                                            value={range.closes}
                                            onChange={(closes) => setDay(weekday, ranges.map((r, i) => (i === index ? { ...r, closes } : r)))}
                                        />
                                        {ranges.length > 1 ? (
                                            <IconButton
                                                icon="close"
                                                label={t('removeRange')}
                                                size={ESize.xs}
                                                color="text-gray-500"
                                                className="size-8"
                                                onClick={() => setDay(weekday, ranges.filter((_, i) => i !== index))}
                                            />
                                        ) : null}
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    className={LINK_BUTTON}
                                    disabled={ranges.length >= MAX_RANGES}
                                    onClick={() => setDay(weekday, [...ranges, { opens: '21:00', closes: '23:00' }])}
                                >
                                    + {t('addRange')}
                                </button>
                            </div>
                        ) : null}
                    </li>
                );
            })}
        </ul>
    );
}

/** First thing to fix before saving, already translated. Overlapping ranges are checked by the server. */
export function scheduleProblem(
    input: ScheduleInput,
    t: ReturnType<typeof useTranslations<'settings.hours'>>,
    dayName: (weekday: number) => string,
): string | null {
    if (!input.name.trim()) return t('errors.name');
    const day = input.week.findIndex((ranges) => ranges.some((r) => !TIME_PATTERN.test(r.opens) || !TIME_PATTERN.test(r.closes)));
    if (day >= 0) return t('errors.time', { day: dayName(day) });
    return null;
}

export interface ScheduleDraft extends ScheduleInput {
    id?: string;
    isDefault?: boolean;
}

interface IOpeningScheduleEditor {
    initial: ScheduleDraft;
    saving: boolean;
    /** Counting the days that use it, before the delete question. */
    deleting?: boolean;
    onSave: (draft: ScheduleDraft) => void;
    onCancel: () => void;
    onDelete?: () => void;
    onDirtyChange: (dirty: boolean) => void;
}

/** Name, color and weekly hours of one schedule. */
export default function OpeningScheduleEditor({ initial, saving, deleting = false, onSave, onCancel, onDelete, onDirtyChange }: Readonly<IOpeningScheduleEditor>) {
    const t = useTranslations('settings.hours');
    const tCommon = useTranslations('common');
    const [draft, setDraft] = useState<ScheduleDraft>(() => ({ ...initial, week: cloneWeek(initial.week) }));
    const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
    useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
    useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
    const idPrefix = `schedule-${initial.id ?? 'new'}`;

    return (
        <form
            id="opening-schedule-editor"
            className="space-y-4"
            onSubmit={(event) => {
                event.preventDefault();
                onSave(draft);
            }}
        >
            <Input
                id={`${idPrefix}-name`}
                size={EInputSize.small}
                label={t('scheduleName')}
                placeholder={t('scheduleNamePlaceholder')}
                value={draft.name}
                maxLength={40}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
            />

            <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-gray-700">{t('color')}</legend>
                <div className="flex flex-wrap gap-2">
                    {SCHEDULE_COLORS.map((color: ScheduleColor) => {
                        const active = draft.color === color;
                        return (
                            <button
                                key={color}
                                type="button"
                                aria-label={t(`colors.${color}`)}
                                aria-pressed={active}
                                onClick={() => setDraft((prev) => ({ ...prev, color }))}
                                className={`flex size-9 items-center justify-center rounded-full ring-offset-2 ring-offset-white transition-shadow ${active ? 'ring-2 ring-gray-900' : 'hover:ring-2 hover:ring-gray-300'}`}
                            >
                                <span className={`size-6 rounded-full ${SCHEDULE_COLOR_CLASSES[color].dot}`} />
                            </button>
                        );
                    })}
                </div>
            </fieldset>

            <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <span className="text-sm font-medium text-gray-700">{t('weekHours')}</span>
                    <button
                        type="button"
                        className={`${LINK_BUTTON} whitespace-nowrap`}
                        onClick={() => setDraft((prev) => ({ ...prev, week: prev.week.map(() => prev.week[0].map((r) => ({ ...r }))) }))}
                    >
                        {t('sameEveryDay')}
                    </button>
                </div>
                <WeekEditor idPrefix={idPrefix} week={draft.week} onChange={(week) => setDraft((prev) => ({ ...prev, week }))} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <Button
                    id={`${idPrefix}-save`}
                    htmlType="submit"
                    type={EButtonType.primary}
                    text={tCommon('save')}
                    size={EButtonSize.small}
                    isLoading={saving}
                    loadingText={tCommon('saving')}
                    disabled={saving}
                />
                <Button
                    id={`${idPrefix}-cancel`}
                    htmlType="button"
                    type={EButtonType.secondary}
                    text={tCommon('cancel')}
                    size={EButtonSize.small}
                    onClick={onCancel}
                />
                {onDelete && !initial.isDefault ? (
                    <button
                        id={`${idPrefix}-delete`}
                        type="button"
                        className="ms-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-danger-600 hover:bg-danger-25 disabled:opacity-60"
                        disabled={deleting || saving}
                        aria-busy={deleting || undefined}
                        onClick={onDelete}
                    >
                        {deleting ? <Spinner size={ESize.xs} color="text-danger-600" /> : null}
                        {tCommon('delete')}
                    </button>
                ) : null}
            </div>
        </form>
    );
}
