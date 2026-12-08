import { useEffect, type UIEvent } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';

/** How close to the bottom (px) the list must be before the next page is loaded. */
const LOAD_MORE_DISTANCE = 120;

interface NotificationPage<T> {
    data: T[];
    meta: { total: number; page: number; perPage: number; unread: number };
}

interface NotificationInboxOptions<T> {
    /** Must be a stable reference (a module constant). */
    queryKey: readonly string[];
    fetchPage: (page: number) => Promise<NotificationPage<T>>;
    open: boolean;
    enabled?: boolean;
    pollMs: number;
    staleTime?: number;
}

/** A notification menu that loads older entries as it is scrolled. */
export function useNotificationInbox<T extends { id: string }>({
    queryKey,
    fetchPage,
    open,
    enabled = true,
    pollMs,
    staleTime,
}: NotificationInboxOptions<T>) {
    const queryClient = useQueryClient();
    const query = useInfiniteQuery({
        queryKey,
        queryFn: ({ pageParam }) => fetchPage(pageParam),
        initialPageParam: 1,
        getNextPageParam: ({ meta }) => (meta.page * meta.perPage < meta.total ? meta.page + 1 : undefined),
        enabled,
        staleTime,
        // Socket toasts can miss on reconnect / multi-instance; poll while the tab is open.
        refetchInterval: (q) => (q.state.dataUpdatedAt && document.visibilityState === 'hidden' ? false : pollMs),
        refetchOnWindowFocus: true,
    });

    // A closed menu keeps only the newest page, so polling stays a single request.
    useEffect(() => {
        if (open) return;
        queryClient.setQueryData<InfiniteData<NotificationPage<T>>>(queryKey, (cached) =>
            cached && cached.pages.length > 1
                ? { pages: cached.pages.slice(0, 1), pageParams: cached.pageParams.slice(0, 1) }
                : cached,
        );
    }, [open, queryClient, queryKey]);

    // A notification arriving between two page loads shifts the pages by one: drop the repeat.
    const items = [
        ...new Map((query.data?.pages ?? []).flatMap((page) => page.data).map((item) => [item.id, item])).values(),
    ];

    const onScroll = (event: UIEvent<HTMLElement>) => {
        const list = event.currentTarget;
        if (list.scrollHeight - list.scrollTop - list.clientHeight > LOAD_MORE_DISTANCE) return;
        if (query.hasNextPage && !query.isFetching) void query.fetchNextPage({ cancelRefetch: false });
    };

    return {
        items,
        unread: query.data?.pages[0]?.meta.unread ?? 0,
        onScroll,
        isLoading: query.isLoading,
        isFetching: query.isFetching,
        isFetchingMore: query.isFetchingNextPage,
        isError: query.isError,
        refetch: query.refetch,
    };
}
