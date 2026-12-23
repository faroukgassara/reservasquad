'use client';

import { twMerge } from 'tailwind-merge';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import { EInputSize, IconComponentsEnum } from '@/Enum/Enum';

const FILTER = 'rounded-lg border-gray-200 bg-white font-medium text-gray-700 hover:border-gray-300';
const ACTIVE_FILTER = 'rounded-lg border-primary-300 bg-primary-25 font-medium text-primary-700 hover:border-primary-400';
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1';

/** The quiet look of a filter field, tinted once it narrows the list. */
export function filterFieldClass(active: boolean): string {
    return active ? ACTIVE_FILTER : FILTER;
}

interface IFilterSelect {
    id: string;
    ariaLabel?: string;
    icon?: keyof typeof IconComponentsEnum;
    options: { value: string; label: string }[];
    value: string;
    /** The "everything" value: any other value marks the filter as active. */
    allValue: string;
    onChange: (value: string) => void;
    searchable?: boolean;
    className?: string;
}

/** A label-less filter dropdown: its current option says what it filters. */
export function FilterSelect({ id, ariaLabel, icon, options, value, allValue, onChange, searchable, className }: Readonly<IFilterSelect>) {
    return (
        <Dropdown
            id={id}
            ariaLabel={ariaLabel}
            size={EInputSize.small}
            leftIcon={icon}
            containerClassName={twMerge('w-full sm:w-48', className)}
            className={filterFieldClass(value !== allValue)}
            options={options}
            value={value}
            searchable={searchable}
            onChange={(next) => {
                if (typeof next === 'string') onChange(next);
            }}
        />
    );
}

interface ISegmented<T extends string> {
    label: string;
    options: { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    className?: string;
}

/** A small two-or-three way switch, the same height as the filter fields. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: Readonly<ISegmented<T>>) {
    return (
        <div
            role="radiogroup"
            aria-label={label}
            className={twMerge('inline-flex min-h-8 max-w-full shrink-0 items-stretch rounded-lg bg-gray-100 p-0.5', className)}
        >
            {options.map((option) => {
                const active = option.value === value;
                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChange(option.value)}
                        className={twMerge(
                            // On a phone, a long name takes two lines instead of leaving the screen.
                            'min-h-7 flex-auto cursor-pointer rounded-md px-3 text-sm leading-tight font-medium transition-colors sm:flex-1 sm:whitespace-nowrap',
                            active ? 'bg-white font-semibold text-gray-900 shadow-xs' : 'text-gray-500 hover:text-gray-900',
                            FOCUS,
                        )}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

/** The white strip that holds a page's filters. */
export function FilterBar({ children, className }: Readonly<{ children: React.ReactNode; className?: string }>) {
    return (
        <div
            className={twMerge(
                'flex flex-wrap items-center gap-2 rounded-2xl border border-gray-100 bg-white px-3 py-2.5 shadow-xs sm:px-4',
                className,
            )}
        >
            {children}
        </div>
    );
}
