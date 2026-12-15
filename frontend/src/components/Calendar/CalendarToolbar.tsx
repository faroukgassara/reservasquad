'use client';

import type { ReactNode } from 'react';
import { twMerge } from 'tailwind-merge';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Icon from '@/components/Primitives/Icon/Icon';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { EInputSize, ESize, IconComponentsEnum } from '@/Enum/Enum';

export type CalendarToolbarView = 'day' | 'week' | 'month';

interface IOption {
    value: string;
    label: string;
}

export interface ICalendarToolbar {
    labels: {
        today: string;
        prev: string;
        next: string;
        chooseDate: string;
        exportPdf: string;
        findRoom: string;
        views: string;
    };
    periodLabel: string;
    view: CalendarToolbarView;
    viewOptions: { value: CalendarToolbarView; label: string }[];
    onViewChange: (view: CalendarToolbarView) => void;
    onPrev: () => void;
    onNext: () => void;
    onToday: () => void;
    isDatePickerOpen: boolean;
    onToggleDatePicker: () => void;
    /** The popover itself, positioned under the period title. */
    datePicker?: ReactNode;
    roomOptions: IOption[];
    roomId: string;
    onRoomChange: (id: string) => void;
    professorOptions: IOption[];
    professorId: string;
    onProfessorChange: (id: string) => void;
    roomsLoading?: boolean;
    professorsLoading?: boolean;
    isExporting: boolean;
    onExport: () => void;
    onFindRoom?: () => void;
}

const FOCUS =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1';
const ICON_BUTTON = twMerge(
    'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 active:bg-gray-100',
    FOCUS,
);
const FILTER = 'rounded-lg border-gray-200 bg-white font-medium text-gray-700 hover:border-gray-300';
const ACTIVE_FILTER =
    'rounded-lg border-primary-300 bg-primary-25 font-medium text-primary-700 hover:border-primary-400';

/** Date navigation, view switch, filters and actions above the calendar grid. */
export default function CalendarToolbar({
    labels,
    periodLabel,
    view,
    viewOptions,
    onViewChange,
    onPrev,
    onNext,
    onToday,
    isDatePickerOpen,
    onToggleDatePicker,
    datePicker,
    roomOptions,
    roomId,
    onRoomChange,
    professorOptions,
    professorId,
    onProfessorChange,
    roomsLoading,
    professorsLoading,
    isExporting,
    onExport,
    onFindRoom,
}: Readonly<ICalendarToolbar>) {
    return (
        <div className="rounded-2xl border border-gray-100 bg-white shadow-xs">
            {/* Where am I, and how much of it do I see. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5">
                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
                    <button
                        id="cal-today"
                        type="button"
                        onClick={onToday}
                        className={twMerge(
                            'h-9 shrink-0 cursor-pointer rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900',
                            FOCUS,
                        )}
                    >
                        {labels.today}
                    </button>
                    <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
                        <button
                            id="cal-prev"
                            type="button"
                            aria-label={labels.prev}
                            title={labels.prev}
                            onClick={onPrev}
                            className={twMerge(ICON_BUTTON, 'border-e border-gray-200 rtl:-scale-x-100')}
                        >
                            <Icon name={IconComponentsEnum.chevronLeft} size={ESize.sm} color="text-gray-600" />
                        </button>
                        <button
                            id="cal-next"
                            type="button"
                            aria-label={labels.next}
                            title={labels.next}
                            onClick={onNext}
                            className={twMerge(ICON_BUTTON, 'rtl:-scale-x-100')}
                        >
                            <Icon name={IconComponentsEnum.chevronRight} size={ESize.sm} color="text-gray-600" />
                        </button>
                    </div>
                    <div className="relative order-first w-full min-w-0 sm:order-none sm:w-auto">
                        <button
                            id="cal-period"
                            type="button"
                            aria-label={labels.chooseDate}
                            aria-haspopup="dialog"
                            aria-expanded={isDatePickerOpen}
                            onClick={onToggleDatePicker}
                            className={twMerge(
                                'group inline-flex h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-lg font-semibold -ms-2 sm:ms-0 capitalize text-gray-900 transition-colors hover:bg-gray-50',
                                isDatePickerOpen && 'bg-gray-50',
                                FOCUS,
                            )}
                        >
                            <span className="truncate tabular-nums">{periodLabel}</span>
                            <span
                                className={twMerge(
                                    'inline-flex shrink-0 transition-transform duration-200',
                                    isDatePickerOpen && 'rotate-180',
                                )}
                            >
                                <Icon name={IconComponentsEnum.chevronDown} size={ESize.sm} color="text-gray-400" />
                            </span>
                        </button>
                        {datePicker}
                    </div>
                </div>

                <div className="flex w-full items-center gap-2 sm:ms-auto sm:w-auto">
                    <div
                        role="radiogroup"
                        aria-label={labels.views}
                        className="flex h-9 flex-1 items-center rounded-lg bg-gray-100 p-0.5 sm:inline-flex sm:flex-none"
                    >
                        {viewOptions.map((option) => {
                            const active = option.value === view;
                            return (
                                <button
                                    key={option.value}
                                    id={`cal-view-${option.value}`}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() => onViewChange(option.value)}
                                    className={twMerge(
                                        'h-8 flex-1 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors sm:flex-none sm:px-3.5',
                                        active
                                            ? 'bg-white font-semibold text-gray-900 shadow-xs'
                                            : 'text-gray-500 hover:text-gray-900',
                                        FOCUS,
                                    )}
                                >
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>
                    {onFindRoom ? (
                        <button
                            id="cal-find-room"
                            type="button"
                            title={labels.findRoom}
                            onClick={onFindRoom}
                            className={twMerge(
                                'inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-primary-500 px-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-primary-600 active:bg-primary-700',
                                FOCUS,
                            )}
                        >
                            <Icon name={IconComponentsEnum.search} size={ESize.sm} color="text-white" />
                            <span className="hidden lg:inline">{labels.findRoom}</span>
                            <span className="sr-only lg:hidden">{labels.findRoom}</span>
                        </button>
                    ) : null}
                </div>
            </div>

            {/* What is shown, and what to do with it. */}
            <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-2.5 sm:px-5">
                <Dropdown
                    id="cal-filter-room"
                    size={EInputSize.small}
                    leftIcon="home"
                    containerClassName="w-[calc(50%-0.25rem)] sm:w-44"
                    className={roomId ? ACTIVE_FILTER : FILTER}
                    options={roomOptions}
                    isLoading={roomsLoading}
                    value={roomId}
                    onChange={(value) => {
                        if (typeof value === 'string') onRoomChange(value);
                    }}
                />
                <Dropdown
                    id="cal-filter-professor"
                    size={EInputSize.small}
                    leftIcon="user"
                    containerClassName="w-[calc(50%-0.25rem)] sm:w-48"
                    className={professorId ? ACTIVE_FILTER : FILTER}
                    options={professorOptions}
                    isLoading={professorsLoading}
                    value={professorId}
                    searchable
                    onChange={(value) => {
                        if (typeof value === 'string') onProfessorChange(value);
                    }}
                />
                <button
                    id="cal-export-pdf"
                    type="button"
                    onClick={onExport}
                    disabled={isExporting}
                    className={twMerge(
                        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 disabled:cursor-wait disabled:opacity-60 sm:ms-auto',
                        FOCUS,
                    )}
                >
                    {isExporting ? (
                        <Spinner size={ESize.xs} color="text-gray-500" />
                    ) : (
                        <Icon name={IconComponentsEnum.pdf} size={ESize.sm} color="text-gray-500" />
                    )}
                    {labels.exportPdf}
                </button>
            </div>
        </div>
    );
}
