'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import Input from '@/components/Primitives/Input/Input';
import { EButtonSize, EButtonType, EInputSize } from '@/Enum/Enum';
import { dateFromKey, keyFromDate, SCHEDULE_COLOR_CLASSES, type ScheduleDef } from '@/lib/opening-calendar-api';

export interface DateSelection {
    from: string;
    to: string;
}

const weekdayOf = (key: string) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;

function keysBetween(from: string, to: string) {
    const keys: string[] = [];
    const cursor = dateFromKey(from);
    const end = dateFromKey(to);
    while (cursor <= end) {
        keys.push(keyFromDate(cursor));
        cursor.setDate(cursor.getDate() + 1);
    }
    return keys;
}

/** "ven. 11 déc." for one day, "7–21 déc." for a range. */
export function useRangeLabel() {
    const locale = useLocale();
    return (selection: DateSelection) => {
        if (selection.from === selection.to) {
            return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(dateFromKey(selection.from));
        }
        return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(
            dateFromKey(selection.from),
            dateFromKey(selection.to),
        );
    };
}

interface IOpeningApplyPanel {
    selection: DateSelection;
    schedules: ScheduleDef[];
    /** Confirmed bookings per date of the selection; undefined while loading. */
    reservationCounts?: Record<string, number>;
    /** Which button is being saved, if any. */
    applying: 'apply' | 'reset' | null;
    onApply: (scheduleId: string | null, note: string | null) => void;
    onClear: () => void;
}

/** What to do with the selected dates: color them with a schedule (and a note) or put them back to normal. */
export default function OpeningApplyPanel({ selection, schedules, reservationCounts, applying, onApply, onClear }: Readonly<IOpeningApplyPanel>) {
    const t = useTranslations('settings.hours');
    const tCommon = useTranslations('common');
    const rangeLabel = useRangeLabel();
    const fallback = schedules.find((s) => s.isDefault);
    const [chosenId, setChosenId] = useState<string | null>(() => schedules.find((s) => !s.isDefault)?.id ?? fallback?.id ?? null);
    const [note, setNote] = useState('');
    const chosen = schedules.find((s) => s.id === chosenId) ?? null;
    const keys = keysBetween(selection.from, selection.to);

    // Bookings already made on dates the action would close. They are kept; the admin decides what to tell people.
    const bookingsOnClosedDates = (schedule: ScheduleDef | null | undefined) =>
        schedule && reservationCounts
            ? keys.filter((key) => schedule.week[weekdayOf(key)].length === 0).reduce((sum, key) => sum + (reservationCounts[key] ?? 0), 0)
            : 0;
    const warning = bookingsOnClosedDates(chosen);

    return (
        <section id="opening-apply-panel" aria-label={t('applyTitle')} className="space-y-3 border-t border-gray-100 px-4 py-4">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 first-letter:uppercase">{rangeLabel(selection)}</p>
                    <p className="text-xs text-gray-500">{t('daysSelected', { count: keys.length })}</p>
                </div>
                <IconButton icon="close" label={t('clearSelection')} color="text-gray-500" className="size-9 shrink-0" onClick={onClear} />
            </div>

            <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-gray-700">{t('applyWith')}</legend>
                <div className="flex flex-wrap gap-2">
                    {schedules.map((schedule) => {
                        const active = schedule.id === chosenId;
                        return (
                            <button
                                key={schedule.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setChosenId(schedule.id)}
                                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-gray-800 ring-1 transition-colors ${
                                    active ? `${SCHEDULE_COLOR_CLASSES[schedule.color].chip} ring-2 ring-gray-900` : 'bg-white ring-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <span aria-hidden className={`size-2.5 rounded-full ${SCHEDULE_COLOR_CLASSES[schedule.color].dot}`} />
                                {schedule.name}
                            </button>
                        );
                    })}
                </div>
            </fieldset>

            <Input
                id="opening-apply-note"
                size={EInputSize.small}
                label={t('note')}
                placeholder={t('notePlaceholder')}
                value={note}
                maxLength={80}
                onChange={(e) => setNote(e.target.value)}
            />

            {warning > 0 ? (
                <p role="status" className="rounded-xl bg-warning-50 px-3 py-2 text-sm font-medium text-warning-800">
                    {t('bookingsWarning', { count: warning })}
                </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
                <Button
                    id="opening-apply"
                    htmlType="button"
                    type={EButtonType.primary}
                    size={EButtonSize.small}
                    text={t('apply')}
                    disabled={!chosen || applying !== null}
                    isLoading={applying === 'apply'}
                    loadingText={tCommon('processing')}
                    onClick={() => onApply(chosenId, note.trim() || null)}
                />
                <Button
                    id="opening-reset"
                    htmlType="button"
                    type={EButtonType.secondary}
                    size={EButtonSize.small}
                    text={t('resetNormal')}
                    disabled={applying !== null}
                    isLoading={applying === 'reset'}
                    loadingText={tCommon('processing')}
                    onClick={() => onApply(null, null)}
                />
            </div>
        </section>
    );
}
