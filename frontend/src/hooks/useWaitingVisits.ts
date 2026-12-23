import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { fetchWaitingVisits, type WaitingVisits } from '@/lib/growth-api';

/** Visitors from the public page who wait for a first answer. One check a minute serves the menus and the pop-up. */
export function useWaitingVisits(): WaitingVisits {
    const { data: session } = useSession();
    const { data } = useQuery({
        queryKey: ['visits-waiting'],
        queryFn: fetchWaitingVisits,
        enabled: session?.user?.role === 'ADMIN',
        refetchInterval: 60_000,
    });
    return data ?? { ready: false, waiting: 0, newest: null };
}
