'use client';

import { useStore } from '@tanstack/react-form';

type FormStore = Parameters<typeof useStore>[0];

/**
 * Whether a form differs from what it opened with. Compares values rather than the form's own
 * `isDirty`, which also turns on when an effect fills the fields.
 */
export function useFormDirty<TValues extends object>(
    form: { store: unknown },
    baseline: TValues,
    ignore: readonly (keyof TValues)[] = [],
): boolean {
    return useStore(form.store as FormStore, (state: unknown) => {
        const values = (state as { values: TValues }).values;
        return (Object.keys(baseline) as (keyof TValues)[]).some(
            (key) => !ignore.includes(key) && (values[key] ?? '') !== (baseline[key] ?? ''),
        );
    }) as boolean;
}
