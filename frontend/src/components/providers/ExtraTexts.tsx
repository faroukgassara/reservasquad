'use client';

import { useMemo, type ReactNode } from 'react';
import { NextIntlClientProvider, useLocale, useMessages, type Messages } from 'next-intl';

/** A nested provider replaces the texts around it, so those are passed on with the new ones. */
export default function ExtraTexts({ messages, children }: Readonly<{ messages: Partial<Messages>; children: ReactNode }>) {
    const shared = useMessages();
    const all = useMemo(() => ({ ...shared, ...messages }), [shared, messages]);
    return (
        <NextIntlClientProvider locale={useLocale()} messages={all}>
            {children}
        </NextIntlClientProvider>
    );
}
