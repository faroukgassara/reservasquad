'use client';

import { useTranslations } from 'next-intl';
import { useVisitSource } from '@/hooks/useVisitSource';
import { whatsappUrl } from '@/lib/visit';
import type WithChildren from '@/types/WithChildren';

/** The words that tell the team where a visitor comes from, "(vu sur : Instagram)", or nothing. */
export function useSourceWords(): string | null {
    const t = useTranslations('visit');
    const source = useVisitSource()?.source;
    if (!source) return null;
    const key = `sources.${source}` as Parameters<typeof t>[0];
    return t.has(key) ? t('message.source', { source: t(key) }) : null;
}

/** Opens WhatsApp with a first message already written. */
export default function VisitWhatsAppLink({
    className,
    label,
    children,
}: Readonly<WithChildren<{ className?: string; label?: string }>>) {
    const t = useTranslations('visit.message');
    const source = useSourceWords();
    return (
        <a
            href={whatsappUrl([t('visit'), source].filter(Boolean).join('\n'))}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className={className}
        >
            {children}
        </a>
    );
}
