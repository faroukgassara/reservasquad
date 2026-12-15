'use client';

import { useId, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { createPortal } from 'react-dom';
import Button from '@/components/Primitives/Button/Button';
import Dropdown from '@/components/Primitives/Dropdown/Dropdown';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EToastType } from '@/Enum/Enum';
import { useDialog } from '@/hooks/useDialog';
import { CAPTION_MAX, postCentreStory, STORY_ACTIONS, type StoryAction } from '@/lib/story-api';
import { prepareStoryPhoto } from '@/lib/story-image';
import { BlobImage } from './BlobImage';
import { storyErrorKey } from './storyText';

/** Post as Biblio Squad: photo, text, an optional button and an optional notification. */
export default function CentreStoryForm({ onClose, onPosted }: Readonly<{ onClose: () => void; onPosted: () => void }>) {
    const t = useTranslations('admin.stories');
    const tStories = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const titleId = useId();
    const picker = useRef<HTMLInputElement>(null);
    const [photo, setPhoto] = useState<Blob | null>(null);
    const [caption, setCaption] = useState('');
    const [action, setAction] = useState<StoryAction | ''>('');
    const [notify, setNotify] = useState(false);
    const [missing, setMissing] = useState(false);
    const [preparing, setPreparing] = useState(false);

    const fail = (key: ReturnType<typeof storyErrorKey>) =>
        openToast(tCommon('error'), tStories(key), { type: EToastType.ERROR });
    const post = useMutation({
        mutationFn: (file: Blob) => postCentreStory(file, { caption, action, notify }),
        onSuccess: () => {
            openToast(tCommon('success'), t('posted'), { type: EToastType.SUCCESS });
            onPosted();
        },
        onError: (error) => fail(storyErrorKey(error)),
    });
    const close = () => {
        if (!post.isPending) onClose();
    };
    const dialogRef = useDialog(close);
    const pick = async (file: File | undefined) => {
        if (!file) return;
        setPreparing(true);
        try {
            setPhoto(await prepareStoryPhoto(file));
        } catch {
            fail('errors.photo');
        } finally {
            setPreparing(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#000]/45 tablet:items-center tablet:p-6">
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="flex max-h-[94dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-3xl bg-white p-4 tablet:rounded-3xl tablet:p-6"
            >
                <h2 id={titleId} className="text-lg font-semibold text-gray-900">
                    {t('post')}
                </h2>
                {photo ? (
                    <div className="flex h-[36dvh] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#111]">
                        <BlobImage blob={photo} alt={tStories('yourPhoto')} className="max-h-full max-w-full object-contain" />
                    </div>
                ) : null}
                <div>
                    <Button
                        id="centre-story-photo"
                        type={EButtonType.secondary}
                        text={photo ? t('changePhoto') : t('choosePhoto')}
                        disabled={post.isPending}
                        isLoading={preparing}
                        loadingText={tCommon('preparing')}
                        onClick={() => picker.current?.click()}
                        className="min-h-11 w-full"
                    />
                    <p className="mt-1 text-xs text-gray-500">{t('photoHint')}</p>
                    {missing && !photo ? (
                        <p role="alert" className="mt-1 text-sm text-danger-600">
                            {t('photoMissing')}
                        </p>
                    ) : null}
                    <input
                        ref={picker}
                        id="centre-story-file"
                        type="file"
                        accept="image/*"
                        aria-label={t('choosePhoto')}
                        className="hidden"
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            void pick(file);
                        }}
                    />
                </div>
                <div>
                    <div className="flex items-baseline justify-between gap-3">
                        <label htmlFor="centre-story-caption" className="text-sm font-medium text-gray-700">
                            {tStories('caption')}
                        </label>
                        <span className="text-xs tabular-nums text-gray-500">
                            <bdi>{`${caption.length}/${CAPTION_MAX}`}</bdi>
                        </span>
                    </div>
                    <textarea
                        id="centre-story-caption"
                        rows={2}
                        dir="auto"
                        maxLength={CAPTION_MAX}
                        value={caption}
                        onChange={(event) => setCaption(event.target.value)}
                        className="mt-1 w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary-500"
                    />
                </div>
                <Dropdown
                    id="centre-story-action"
                    label={t('button')}
                    options={[
                        { value: '', label: t('noButton') },
                        ...STORY_ACTIONS.map((value) => ({ value, label: tStories(`action.${value}`) })),
                    ]}
                    value={action}
                    onChange={(value) => setAction(String(value) as StoryAction | '')}
                />
                <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">{t('notify')}</p>
                        <p className="text-xs text-gray-500">{t('notifyHint')}</p>
                    </div>
                    <Toggle id="centre-story-notify" label={t('notify')} checked={notify} onChange={setNotify} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Button
                        id="centre-story-cancel"
                        type={EButtonType.secondary}
                        text={tCommon('cancel')}
                        disabled={post.isPending}
                        onClick={close}
                        className="min-h-11"
                    />
                    <Button
                        id="centre-story-post"
                        type={EButtonType.primary}
                        text={tStories('publish')}
                        isLoading={post.isPending}
                        loadingText={tCommon('sending')}
                        disabled={post.isPending || preparing}
                        onClick={() => {
                            if (photo) post.mutate(photo);
                            else setMissing(true);
                        }}
                        className="min-h-11"
                    />
                </div>
            </div>
        </div>,
        document.body,
    );
}
