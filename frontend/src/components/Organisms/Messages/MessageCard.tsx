'use client';

import type { ReactNode } from 'react';
import Icon from '@/components/Primitives/Icon/Icon';
import { ESize, IconComponentsEnum } from '@/Enum/Enum';
import { sanitizeMessageHtml } from '@/lib/sanitize';

/**
 * A pop-up message as students see it: icon, title, then rich content (HTML already cleaned by
 * the server, cleaned again here: the admin preview shows the editor's raw HTML). `actions` holds
 * the buttons (none in the admin preview).
 */
export default function MessageCard({
    title,
    html,
    titleId,
    placeholder = false,
    actions,
}: Readonly<{ title: string; html: string; titleId?: string; placeholder?: boolean; actions?: ReactNode }>) {
    return (
        <div className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-xl">
            <div className="flex items-start gap-3 px-6 pt-6">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-500">
                    <Icon name={IconComponentsEnum.info} size={ESize.md} color="text-white" className="text-[#fff]" />
                </span>
                <h2
                    id={titleId}
                    className={`min-w-0 flex-1 pt-1.5 text-lg font-bold break-words ${placeholder ? 'text-gray-400' : 'text-gray-900'}`}
                >
                    {title}
                </h2>
            </div>
            <div
                className={`mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-2 text-sm leading-relaxed break-words ${
                    placeholder ? 'text-gray-400' : 'text-gray-700'
                } [&_a]:font-medium [&_a]:text-primary-600 [&_a]:underline [&_blockquote]:border-s-4 [&_blockquote]:border-gray-200 [&_blockquote]:ps-3 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:font-semibold [&_img]:my-2 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_li]:mb-1 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:ps-5 [&_p]:mb-2 [&_table]:w-full [&_td]:border [&_td]:border-gray-200 [&_td]:p-1 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:ps-5`}
                dangerouslySetInnerHTML={{ __html: sanitizeMessageHtml(html) }}
            />
            {actions ? <div className="border-t border-gray-100 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">{actions}</div> : null}
        </div>
    );
}
