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
    const minutes = Math.max(1, Math.round((now - new Date(createdAt).getTime()) / 60_000));
    const tag = locale === 'ar' ? 'ar-u-nu-latn' : locale;
    if (minutes >= 24 * 60) return new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(new Date(createdAt));
    const format = new Intl.RelativeTimeFormat(tag, {
        style: 'short',
        numeric: 'auto',
    });
    return minutes < 60 ? format.format(-minutes, 'minute') : format.format(-Math.floor(minutes / 60), 'hour');
}
