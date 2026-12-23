import { formatAgo, formatDate } from '@/lib/format';

/** Server refusals shown in the reader's language; the rest gets a general message. */
const REFUSALS: [start: string, key: 'limit' | 'closed' | 'blocked' | 'photo' | 'gone' | 'reports'][] = [
    ['You can post', 'limit'],
    ['Student stories are closed', 'closed'],
    ['You can no longer post', 'blocked'],
    ['This photo cannot be used', 'photo'],
    ['Story not found', 'gone'],
    ['Too many reports', 'reports'],
];

export function storyErrorKey(error: unknown) {
    const message = error instanceof Error ? error.message : '';
    return `errors.${REFUSALS.find(([start]) => message.startsWith(start))?.[1] ?? 'failed'}` as const;
}

/** "il y a 3 h", counted from the last refresh; the date once a day has passed. */
export function storyAge(createdAt: string, now: number, locale: string): string {
    const minutes = Math.round((now - new Date(createdAt).getTime()) / 60_000);
    return (minutes < 24 * 60 && formatAgo(createdAt, now, locale)) || formatDate(createdAt, locale);
}
