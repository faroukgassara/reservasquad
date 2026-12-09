'use client';

import { useEffect, useRef } from 'react';
import { twMerge } from 'tailwind-merge';
import Button from '@/components/Primitives/Button/Button';
import { EButtonSize, EButtonType } from '@/Enum/Enum';
import { NUMPAD_BACKSPACE, NUMPAD_DECIMAL, NUMPAD_SIGN } from '@/lib/pos-numpad';

export interface PosNumpadKey {
    value: string;
    label: string;
    accent?: boolean;
    className?: string;
    type?: EButtonType;
}

interface IPosNumpad {
    id: string;
    rows: PosNumpadKey[][];
    activeValue?: string;
    onKey: (value: string) => void;
    disabled?: boolean;
    /** Extra classes for every key, e.g. a shorter height in a tight panel. */
    keyClassName?: string;
}

/** A barcode scanner types much faster than a person: keys closer than this are not keypad input. */
const SCAN_GAP_MS = 45;
/** Fast typing can overlap two keys; a scanner sends many in a row. From this many close keys on, it is a scan. */
const SCAN_MIN_KEYS = 3;
const APPLY_DELAY_MS = 70;

function keypadValue(key: string): string | null {
    if (/^[0-9]$/.test(key)) return key;
    if (key === '.' || key === ',') return NUMPAD_DECIMAL;
    if (key === '-') return NUMPAD_SIGN;
    if (key === 'Backspace') return NUMPAD_BACKSPACE;
    return null;
}

/** The physical keyboard drives the visible keypad, except while typing in a field or in a dialog. */
function usePhysicalKeypad(
    container: React.RefObject<HTMLDivElement | null>,
    onKey: (value: string) => void,
    disabled: boolean,
) {
    const onKeyRef = useRef<(value: string) => void>(onKey);
    useEffect(() => {
        onKeyRef.current = onKey;
    });

    useEffect(() => {
        if (disabled) return;
        let lastAt = 0;
        let closeKeys = 1;
        let pending: number[] = [];
        const cancelPending = () => {
            pending.forEach((timer) => window.clearTimeout(timer));
            pending = [];
        };

        const onKeyDown = (event: KeyboardEvent) => {
            const now = Date.now();
            closeKeys = now - lastAt < SCAN_GAP_MS ? closeKeys + 1 : 1;
            lastAt = now;
            if (closeKeys >= SCAN_MIN_KEYS) {
                // A scanner: drop the keys already waiting too, so no digit of the code reaches the amount.
                cancelPending();
                return;
            }
            if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
            const value = keypadValue(event.key);
            if (value === null || !container.current?.offsetParent) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
            if (document.querySelector('[aria-modal="true"]')) return;
            event.preventDefault();
            pending.push(window.setTimeout(() => onKeyRef.current?.(value), APPLY_DELAY_MS));
        };

        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            cancelPending();
        };
    }, [container, disabled]);
}

export default function PosNumpad({ id, rows, activeValue, onKey, disabled = false, keyClassName }: Readonly<IPosNumpad>) {
    const columns = Math.max(...rows.map((row) => row.length));
    const gridRef = useRef<HTMLDivElement>(null);
    usePhysicalKeypad(gridRef, onKey, disabled);

    return (
        // A keypad keeps the same order in every language.
        <div
            ref={gridRef}
            dir="ltr"
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
            {rows.flat().map((key, index) => {
                const isActive = activeValue === key.value;
                const buttonType = key.type ?? (isActive ? EButtonType.primary : EButtonType.secondary);
                return (
                    <Button
                        key={`${key.value}-${index}`}
                        id={`${id}-key-${index}`}
                        type={buttonType}
                        size={EButtonSize.large}
                        text={key.label}
                        disabled={disabled}
                        onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
                            e.currentTarget.blur();
                            onKey(key.value);
                        }}
                        className={twMerge(
                            'h-11 rounded-lg px-1 tabular-nums font-semibold transition-all',
                            key.accent && !isActive && 'bg-gray-100 hover:bg-gray-200 text-gray-800',
                            keyClassName,
                            key.className,
                        )}
                    />
                );
            })}
        </div>
    );
}
