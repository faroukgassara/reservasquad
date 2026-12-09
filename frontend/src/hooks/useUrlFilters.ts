'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * List filters kept in the address, so a reload, a bookmark or "back" from a record keeps them.
 * Only values that differ from the defaults are written.
 */
export function useUrlFilters<T extends Record<string, string>>(defaults: T) {
    const [initial] = useState(defaults);
    const [filters, setFilters] = useState<T>(defaults);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const found = Object.keys(initial).filter((key) => params.has(key));
        if (found.length === 0) return;
        // The address is only readable after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setFilters((current) => ({
            ...current,
            ...Object.fromEntries(found.map((key) => [key, params.get(key) ?? ''])),
        }));
    }, [initial]);

    const write = useCallback(
        (next: T) => {
            const params = new URLSearchParams(window.location.search);
            for (const key of Object.keys(initial)) {
                if (next[key] && next[key] !== initial[key]) params.set(key, next[key]);
                else params.delete(key);
            }
            const query = params.toString();
            window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
        },
        [initial],
    );

    const update = useCallback(
        (patch: Partial<T>) => {
            const next = { ...filters, ...patch };
            setFilters(next);
            write(next);
        },
        [filters, write],
    );

    const reset = useCallback(() => {
        setFilters(initial);
        write(initial);
    }, [initial, write]);

    return { filters, update, reset };
}
