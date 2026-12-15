'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import Icon from '@/components/Primitives/Icon/Icon';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { storyPhotoQuery } from '@/components/Organisms/Stories/BlobImage';
import { storyErrorKey } from '@/components/Organisms/Stories/storyText';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { firstUnseen, storiesQuery, STORIES_QUERY_KEY, unmuteAllStories, type StoryGroup } from '@/lib/story-api';
import { prepareStoryPhoto } from '@/lib/story-image';
import EspaceStoryAvatar from './EspaceStoryAvatar';
import EspaceStoryComposer from './EspaceStoryComposer';
import EspaceStoryViewer from './EspaceStoryViewer';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500';

/** The newest bubbles open at once: their photo is already there. The others start when touched. */
const READY_AHEAD = 2;

function StoriesSkeleton({ label }: Readonly<{ label: string }>) {
    return (
        <div role="status" id="espace-stories-loading" className="mt-4">
            <span className="sr-only">{label}</span>
            <div className="flex min-h-11 items-center">
                <Skeleton className="h-5 w-20" />
            </div>
            <div className="flex gap-3 overflow-hidden py-1">
                {[0, 1, 2, 3].map((key) => (
                    <div key={key} className="flex w-18 shrink-0 flex-col items-center">
                        <Skeleton className="size-17 rounded-full" />
                        <Skeleton className="mt-2 h-3 w-12" />
                    </div>
                ))}
            </div>
        </div>
    );
}

interface IEspaceStories {
    firstName: string;
    lastName: string;
    imageUrl: string | null;
}

/** The row of bubbles on the home page. Nothing at all when there is nothing to see or post. */
export default function EspaceStories({ firstName, lastName, imageUrl }: Readonly<IEspaceStories>) {
    const t = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const picker = useRef<HTMLInputElement>(null);
    const [preparing, setPreparing] = useState(false);
    const [photo, setPhoto] = useState<Blob | null>(null);
    const [viewing, setViewing] = useState<{ groups: StoryGroup[]; key: string; now: number } | null>(null);

    const { data, dataUpdatedAt, isPending } = useQuery({ ...storiesQuery, refetchInterval: 60_000 });
    const preload = (id: string | undefined) => {
        if (id) void queryClient.prefetchQuery(storyPhotoQuery('student', id));
    };
    const ahead = (data?.groups ?? [])
        .filter((group) => !group.seen)
        .slice(0, READY_AHEAD)
        .map((group) => group.stories[firstUnseen(group)].id)
        .join(' ');
    useEffect(() => {
        for (const id of ahead.split(' ').filter(Boolean)) void queryClient.prefetchQuery(storyPhotoQuery('student', id));
    }, [ahead, queryClient]);
    const refresh = () => queryClient.invalidateQueries({ queryKey: STORIES_QUERY_KEY });
    const fail = (key: ReturnType<typeof storyErrorKey>) =>
        openToast(tCommon('error'), t(key), { type: EToastType.ERROR });
    const unmute = useMutation({
        mutationFn: unmuteAllStories,
        onSuccess: refresh,
        onError: (error) => fail(storyErrorKey(error)),
    });

    if (isPending) return <StoriesSkeleton label={tCommon('loading')} />;
    if (!data || (!data.canPost && data.groups.length === 0 && data.mutedCount === 0)) return null;

    const mine = data.groups.find((group) => group.kind === 'me');
    const others = data.groups.filter((group) => group.kind !== 'me');
    const open = (key: string) => setViewing({ groups: data.groups, key, now: dataUpdatedAt });
    const add = () => {
        if (preparing) return;
        if (data.postsLeft > 0) picker.current?.click();
        else fail('errors.limit');
    };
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

    const bubble = (group: Pick<StoryGroup, 'kind' | 'name' | 'imageUrl'>, ring: string) => (
        <span className={twMerge('flex size-17 items-center justify-center rounded-full border-2', ring)}>
            <EspaceStoryAvatar group={group} className="size-14" />
        </span>
    );
    const label = 'mt-1 block w-full truncate text-center text-xs text-gray-700';

    return (
        <section aria-label={t('title')} className="mt-4">
            <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-gray-900">{t('title')}</h2>
                <Link
                    href={Routes.Espace.stories}
                    id="espace-story-archive"
                    className={twMerge('inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-primary-600', focusRing)}
                >
                    <Icon name={IconComponentsEnum.archive} size={ESize.sm} color="text-primary-600" />
                    {t('archive')}
                </Link>
            </div>
            <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
                {mine || data.canPost ? (
                    <li className="relative w-18 shrink-0">
                        <button
                            type="button"
                            id="espace-story-mine"
                            aria-label={mine ? t('openMine') : t('add')}
                            onPointerDown={() => preload(mine?.stories[0].id)}
                            onClick={() => (mine ? open(mine.key) : add())}
                            className={twMerge('flex w-full cursor-pointer flex-col items-center rounded-xl', focusRing)}
                        >
                            {bubble(
                                { kind: 'me', name: `${firstName} ${lastName}`, imageUrl },
                                mine ? 'border-gray-300' : 'border-dashed border-gray-300',
                            )}
                            <span className={label}>{t('mine')}</span>
                        </button>
                        {data.canPost ? (
                            <button
                                type="button"
                                id="espace-story-add"
                                aria-label={t('add')}
                                disabled={preparing}
                                aria-busy={preparing || undefined}
                                onClick={add}
                                className={twMerge(
                                    'absolute end-0 top-11 flex size-6 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-primary-500 before:absolute before:-inset-2 hover:bg-primary-600',
                                    focusRing,
                                )}
                            >
                                {preparing ? (
                                    <Spinner size={ESize.xs} color="text-white" />
                                ) : (
                                    <Icon name={IconComponentsEnum.plus} size={ESize.xs} color="text-white" />
                                )}
                            </button>
                        ) : null}
                    </li>
                ) : null}
                {others.map((group) => (
                    <li key={group.key} className="w-18 shrink-0">
                        <button
                            type="button"
                            id={`espace-story-${group.key}`}
                            aria-label={t(group.seen ? 'openSeen' : 'openNew', { name: group.name ?? 'Biblio Squad' })}
                            onPointerDown={() => preload(group.stories[firstUnseen(group)].id)}
                            onClick={() => open(group.key)}
                            className={twMerge('flex w-full cursor-pointer flex-col items-center rounded-xl', focusRing)}
                        >
                            {bubble(group, group.seen ? 'border-gray-300' : 'border-danger-600')}
                            <span dir="auto" className={twMerge(label, !group.seen && 'font-semibold text-gray-900')}>
                                {group.name ?? 'Biblio Squad'}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            {data.mutedCount > 0 ? (
                <button
                    type="button"
                    id="espace-story-unmute"
                    disabled={unmute.isPending}
                    aria-busy={unmute.isPending || undefined}
                    onClick={() => unmute.mutate()}
                    className={twMerge('inline-flex items-center gap-1.5 disabled:opacity-60 min-h-11 cursor-pointer text-xs font-medium text-gray-600 underline', focusRing)}
                >
                    {unmute.isPending ? <Spinner size={ESize.xs} color="text-gray-600" /> : null}
                    {t('unmute', { count: data.mutedCount })}
                </button>
            ) : null}
            <input
                ref={picker}
                id="espace-story-file"
                type="file"
                accept="image/*"
                aria-label={t('add')}
                className="hidden"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    // The same photo can be chosen again after a cancel.
                    event.target.value = '';
                    void pick(file);
                }}
            />
            {photo ? (
                <EspaceStoryComposer
                    photo={photo}
                    onClose={() => setPhoto(null)}
                    onPosted={() => {
                        setPhoto(null);
                        refresh();
                    }}
                />
            ) : null}
            {viewing ? (
                <EspaceStoryViewer
                    groups={viewing.groups}
                    startKey={viewing.key}
                    now={viewing.now}
                    onClose={() => {
                        setViewing(null);
                        refresh();
                    }}
                />
            ) : null}
        </section>
    );
}
