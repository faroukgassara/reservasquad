'use client';

import { useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useLocale, useTranslations } from 'next-intl';
import EspacePageHeader from '@/components/Organisms/Espace/EspacePageHeader';
import EspaceStoryViewer from '@/components/Organisms/Espace/EspaceStoryViewer';
import StoryPhoto from '@/components/Organisms/Stories/BlobImage';
import { storyAge } from '@/components/Organisms/Stories/storyText';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { EButtonType } from '@/Enum/Enum';
import { fetchStoryArchive, STORIES_QUERY_KEY, type StoryGroup } from '@/lib/story-api';

/** My own stories, for me alone: the live ones, then those that ended. */
export default function EspaceStoryArchivePage() {
    const t = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const { data: session } = useSession();
    const queryClient = useQueryClient();
    const [viewing, setViewing] = useState<{ group: StoryGroup; id: string; now: number } | null>(null);
    const { data, dataUpdatedAt, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
        queryKey: [...STORIES_QUERY_KEY, 'archive'],
        queryFn: ({ pageParam }) => fetchStoryArchive(pageParam),
        initialPageParam: 1,
        getNextPageParam: ({ meta }) => (meta.page * meta.perPage < meta.total ? meta.page + 1 : undefined),
    });
    // A story posted between two page loads shifts the pages by one: drop the repeat.
    const stories = [
        ...new Map((data?.pages ?? []).flatMap((page) => page.data).map((story) => [story.id, story])).values(),
    ];

    const open = (id: string) =>
        setViewing({
            id,
            now: dataUpdatedAt,
            group: {
                kind: 'me',
                key: 'me',
                name: `${session?.user?.firstName ?? ''} ${session?.user?.lastName ?? ''}`.trim(),
                imageUrl: session?.user?.imageUrl || null,
                seen: true,
                // Read in the order they were lived, like the live ones.
                stories: [...stories]
                    .reverse()
                    .map((story) => ({ ...story, action: null, expiresAt: '', seen: true, reaction: null })),
            },
        });

    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <EspacePageHeader title={t('archive')} subtitle={t('archiveHint')} />
            {!data ? (
                isError ? (
                    <ErrorState onRetry={() => void refetch()} />
                ) : (
                    <div className="grid grid-cols-3 gap-2 tablet:grid-cols-4">
                        {[0, 1, 2].map((key) => (
                            <Skeleton key={key} className="aspect-[9/16] w-full rounded-xl" />
                        ))}
                    </div>
                )
            ) : stories.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
                    {t('archiveEmpty')}
                </p>
            ) : (
                <ul className="grid grid-cols-3 gap-2 tablet:grid-cols-4">
                    {stories.map((story) => (
                        <li key={story.id}>
                            <button
                                type="button"
                                id={`story-archive-${story.id}`}
                                aria-label={t('archiveOpen', { date: storyAge(story.createdAt, dataUpdatedAt, locale) })}
                                onClick={() => open(story.id)}
                                className="relative block aspect-[9/16] w-full cursor-pointer overflow-hidden rounded-xl bg-[#111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                            >
                                <StoryPhoto
                                    scope="student"
                                    id={story.id}
                                    alt={story.caption ?? ''}
                                    errorText={t('errors.gone')}
                                    className="absolute inset-0 size-full object-cover"
                                />
                                {story.live ? (
                                    <span className="absolute start-1.5 top-1.5 rounded-full bg-[#c4161c] px-2 py-0.5 text-xs font-semibold text-[#fff]">
                                        {t('live')}
                                    </span>
                                ) : null}
                                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#000]/80 to-transparent px-2 pb-2 pt-8 text-start text-xs text-[#fff]">
                                    <span className="block truncate font-semibold">
                                        {storyAge(story.createdAt, dataUpdatedAt, locale)}
                                    </span>
                                    <span className="block truncate">{t('views', { count: story.views })}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {hasNextPage ? (
                <Button
                    id="story-archive-more"
                    type={EButtonType.secondary}
                    text={t('archiveMore')}
                    isLoading={isFetchingNextPage}
                    loadingText={tCommon('loading')}
                    disabled={isFetchingNextPage}
                    onClick={() => void fetchNextPage()}
                    className="min-h-11 self-center"
                />
            ) : null}
            {viewing ? (
                <EspaceStoryViewer
                    groups={[viewing.group]}
                    startKey="me"
                    startStoryId={viewing.id}
                    now={viewing.now}
                    onClose={() => {
                        setViewing(null);
                        void queryClient.invalidateQueries({ queryKey: STORIES_QUERY_KEY });
                    }}
                />
            ) : null}
        </div>
    );
}
