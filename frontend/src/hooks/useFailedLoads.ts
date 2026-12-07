'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { notifyManager, useQueryClient } from '@tanstack/react-query';

/**
 * Whether any data now on screen failed to load, so that a server error is never read as
 * "there is nothing". `retry` reloads only what failed.
 */
export function useFailedLoads(): { failed: boolean; retry: () => void } {
    const queryClient = useQueryClient();
    const subscribe = useCallback(
        (onChange: () => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
        [queryClient],
    );
    const failed = useSyncExternalStore(
        subscribe,
        () => queryClient.getQueryCache().findAll({ type: 'active' }).some((query) => query.state.status === 'error'),
        () => false,
    );
    const retry = useCallback(() => {
        void queryClient.refetchQueries({ type: 'active', predicate: (query) => query.state.status === 'error' });
    }, [queryClient]);

    return { failed, retry };
}
