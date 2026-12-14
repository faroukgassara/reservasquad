'use client';

import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { useDialog } from '@/hooks/useDialog';

/** A panel over the bottom of a story or a conversation; its parent must be positioned. */
export default function EspaceSheet({
    title,
    onClose,
    children,
}: Readonly<{ title: string; onClose: () => void; children: ReactNode }>) {
    const tCommon = useTranslations('common');
    const titleId = useId();
    const dialogRef = useDialog(onClose);
    return (
        <div className="absolute inset-0 z-20 flex flex-col justify-end bg-[#000]/50" onClick={onClose}>
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(event) => event.stopPropagation()}
                className="max-h-[70%] overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
                <h2 id={titleId} className="text-base font-semibold text-gray-900">
                    {title}
                </h2>
                {children}
                <button
                    type="button"
                    id="story-sheet-close"
                    onClick={onClose}
                    className="mt-3 min-h-11 w-full cursor-pointer rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-primary-500"
                >
                    {tCommon('close')}
                </button>
            </div>
        </div>
    );
}

export const sheetRowClass =
    'flex min-h-12 w-full cursor-pointer items-center rounded-xl px-3 text-start text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-500 disabled:opacity-50';
