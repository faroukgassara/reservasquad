'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import { BlobImage } from '@/components/Organisms/Stories/BlobImage';
import { storyErrorKey } from '@/components/Organisms/Stories/storyText';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType } from '@/Enum/Enum';
import { useDialog } from '@/hooks/useDialog';
import { CAPTION_MAX, postStory } from '@/lib/story-api';

interface IEspaceStoryComposer {
    photo: Blob;
    onClose: () => void;
    onPosted: () => void;
}

/** The chosen photo and a short text. */
export default function EspaceStoryComposer({ photo, onClose, onPosted }: Readonly<IEspaceStoryComposer>) {
    const t = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const titleId = useId();
    const [caption, setCaption] = useState('');

    const post = useMutation({
        mutationFn: () => postStory(photo, { caption }),
        onSuccess: () => {
            openToast(t('postedTitle'), t('postedBody'), { type: EToastType.SUCCESS });
            onPosted();
        },
        onError: (error) => openToast(tCommon('error'), t(storyErrorKey(error)), { type: EToastType.ERROR }),
    });
    const close = () => {
        if (!post.isPending) onClose();
    };
    const dialogRef = useDialog(close);

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#000]/60 tablet:items-center tablet:p-6">
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="flex max-h-[96dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] tablet:rounded-3xl tablet:p-6"
            >
                <h2 id={titleId} className="text-lg font-semibold text-gray-900">
                    {t('newTitle')}
                </h2>
                <div className="flex h-[42dvh] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#111]">
                    <BlobImage blob={photo} alt={t('yourPhoto')} className="max-h-full max-w-full object-contain" />
                </div>
                <div>
                    <div className="flex items-baseline justify-between gap-3">
                        <label htmlFor="story-caption" className="text-sm font-medium text-gray-700">
                            {t('caption')}
                        </label>
                        <span className="text-xs tabular-nums text-gray-500">
                            <bdi>{`${caption.length}/${CAPTION_MAX}`}</bdi>
                        </span>
                    </div>
                    <textarea
                        id="story-caption"
                        rows={2}
                        dir="auto"
                        maxLength={CAPTION_MAX}
                        value={caption}
                        placeholder={t('captionPlaceholder')}
                        onChange={(event) => setCaption(event.target.value)}
                        className="mt-1 w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 placeholder:text-gray-500 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary-500"
                    />
                </div>
                <p className="text-xs text-gray-500">{t('visibleTo')}</p>
                <div className="grid grid-cols-2 gap-3">
                    <Button
                        id="story-cancel"
                        type={EButtonType.secondary}
                        text={tCommon('cancel')}
                        disabled={post.isPending}
                        onClick={close}
                        className="min-h-11"
                    />
                    <Button
                        id="story-post"
                        type={EButtonType.primary}
                        text={t('publish')}
                        isLoading={post.isPending}
                        loadingText={tCommon('sending')}
                        disabled={post.isPending}
                        onClick={() => post.mutate()}
                        className="min-h-11"
                    />
                </div>
            </div>
        </div>,
        document.body,
    );
}
