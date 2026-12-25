'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import PosPagination from '@/components/Organisms/Pos/PosPagination';
import AdminStoryCard from '@/components/Organisms/Stories/AdminStoryCard';
import StoryPhoto from '@/components/Organisms/Stories/BlobImage';
import MessageReports from '@/components/Organisms/Stories/MessageReports';
import CentreStoryForm from '@/components/Organisms/Stories/CentreStoryForm';
import { storyErrorKey } from '@/components/Organisms/Stories/storyText';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import RefreshOverlay from '@/components/Primitives/RefreshOverlay/RefreshOverlay';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Tabs from '@/components/Primitives/Tabs/Tabs';
import Toggle from '@/components/Primitives/Toggle/Toggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useDialog } from '@/hooks/useDialog';
import { useRouter } from '@/i18n/navigation';
import { ADMIN_MESSAGES_QUERY_KEY, fetchMessageSummary } from '@/lib/message-api';
import { Routes } from '@/lib/routes';
import {
    ADMIN_STORIES_QUERY_KEY,
    fetchAdminStories,
    fetchStorySummary,
    removeStory,
    restoreStory,
    setStoriesOpen,
    setStoryAuthorBlocked,
    type AdminStory,
    type StoryShow,
} from '@/lib/story-api';

const PER_PAGE = 12;

function LargePhoto({ story, onClose }: Readonly<{ story: AdminStory; onClose: () => void }>) {
    const t = useTranslations('admin.stories');
    const tCommon = useTranslations('common');
    const dialogRef = useDialog(onClose);
    return createPortal(
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={story.author ?? 'Biblio Squad'}
            onClick={onClose}
            className="fixed inset-0 z-[70] flex flex-col items-center gap-3 bg-[#000]/85 p-4 outline-none"
        >
            <StoryPhoto
                scope="admin"
                id={story.id}
                alt={story.caption ?? ''}
                errorText={t('photoError')}
                className="min-h-0 w-full flex-1 object-contain"
            />
            <Button id="admin-story-large-close" type={EButtonType.secondary} text={tCommon('close')} onClick={onClose} />
        </div>,
        document.body,
    );
}

type Confirm = { kind: 'remove' | 'block'; story: AdminStory } | { kind: 'close' };

export default function StoriesAdminPage() {
    const t = useTranslations('admin.stories');
    const tStories = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const router = useRouter();
    const searchParams = useSearchParams();
    const queryClient = useQueryClient();
    const { openToast } = useToast();
    const { isAllowed } = useAuthorization();
    const isAdmin = isAllowed({ anyRoles: ['ADMIN'] });

    // In the address, so the notification opens the reported ones even when this page is already open.
    const wanted = searchParams.get('show');
    const onMessages = wanted === 'messages';
    const show: StoryShow = wanted === 'reported' || wanted === 'ended' ? wanted : 'live';
    const [paging, setPaging] = useState({ show, page: 1 });
    const page = paging.show === show ? paging.page : 1;
    const [posting, setPosting] = useState(false);
    const [large, setLarge] = useState<AdminStory | null>(null);
    const [confirm, setConfirm] = useState<Confirm | null>(null);

    useEffect(() => {
        if (!isAdmin) router.replace(Routes.Launcher);
    }, [isAdmin, router]);

    const summary = useQuery({
        queryKey: [...ADMIN_STORIES_QUERY_KEY, 'summary'],
        queryFn: fetchStorySummary,
        enabled: isAdmin,
        refetchInterval: 60_000,
    });
    const list = useQuery({
        queryKey: [...ADMIN_STORIES_QUERY_KEY, show, page],
        queryFn: () => fetchAdminStories({ show, page, perPage: PER_PAGE }),
        placeholderData: keepPreviousData,
        enabled: isAdmin && !onMessages,
        refetchInterval: 60_000,
    });
    const messages = useQuery({
        queryKey: [...ADMIN_MESSAGES_QUERY_KEY, 'summary'],
        queryFn: fetchMessageSummary,
        enabled: isAdmin,
        refetchInterval: 60_000,
    });
    const refresh = () => queryClient.invalidateQueries({ queryKey: ADMIN_STORIES_QUERY_KEY });

    const act = useMutation({
        mutationFn: ({ run }: { run: () => Promise<unknown>; done: string; target: string }) => run(),
        onSuccess: (_, { done }) => openToast(tCommon('success'), done, { type: EToastType.SUCCESS }),
        onError: (error) => openToast(tCommon('error'), tStories(storyErrorKey(error)), { type: EToastType.ERROR }),
        onSettled: () => {
            setConfirm(null);
            // Awaited: the buttons stay locked until the list is up to date.
            return refresh();
        },
    });

    if (!isAdmin) return null;

    const open = summary.data?.studentsCanPost ?? true;
    const switchStories = (value: boolean) => act.mutate({ run: () => setStoriesOpen(value), done: t('saved'), target: 'open' });
    const block = ({ id, authorClientId, authorBlocked }: AdminStory) =>
        act.mutate({
            run: () => setStoryAuthorBlocked(authorClientId ?? '', !authorBlocked),
            done: authorBlocked ? t('unblocked') : t('blocked'),
            target: `block-${id}`,
        });
    const count = (label: string, value?: number) => (value === undefined ? label : `${label} (${value})`);
    const emptyText = { live: t('emptyLive'), reported: t('emptyReported'), ended: t('emptyEnded') }[show];

    return (
        <LayoutWrapper
            title={t('title')}
            subTitle={t('subtitle')}
            rightActions={
                <Button
                    id="admin-story-new"
                    type={EButtonType.primary}
                    icon={{ name: IconComponentsEnum.plus, size: ESize.sm, color: 'text-white' }}
                    text={t('post')}
                    onClick={() => setPosting(true)}
                />
            }
            mainSection={
                <div className="space-y-4">
                    <Tabs
                        variant="pills"
                        options={[
                            { value: 'live', label: count(t('showLive'), summary.data?.live) },
                            { value: 'reported', label: count(t('showReported'), summary.data?.reported) },
                            { value: 'ended', label: t('showEnded') },
                            { value: 'messages', label: count(t('showMessages'), messages.data?.reported) },
                        ]}
                        value={onMessages ? 'messages' : show}
                        onChange={(value) => router.replace(`${Routes.StudentSpace.stories}?show=${value}`)}
                    />

                    {onMessages ? null : (
                        <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-gray-900">{t('studentsCanPost')}</p>
                                <p className="text-sm text-gray-500">{t('studentsCanPostHint')}</p>
                            </div>
                            <Toggle
                                // Back to the saved value when the question is cancelled.
                                key={`${open}-${confirm?.kind === 'close'}`}
                                id="admin-stories-open"
                                label={t('studentsCanPost')}
                                checked={open}
                                disabled={!summary.data || act.isPending}
                                isLoading={act.isPending && act.variables.target === 'open'}
                                onChange={(value) => (value ? switchStories(true) : setConfirm({ kind: 'close' }))}
                            />
                        </div>
                    )}

                    {onMessages ? (
                        <MessageReports />
                    ) : list.isLoading ? (
                        <div className="grid gap-4 laptop:grid-cols-2">
                            <Skeleton className="h-56 w-full rounded-2xl" />
                            <Skeleton className="h-56 w-full rounded-2xl" />
                        </div>
                    ) : !list.data ? (
                        <ErrorState onRetry={() => void list.refetch()} />
                    ) : list.data.data.length === 0 ? (
                        <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
                            {emptyText}
                        </p>
                    ) : (
                        <div className="relative">
                        {list.isPlaceholderData ? <RefreshOverlay /> : null}
                        <ul className="grid gap-4 laptop:grid-cols-2 desktop:grid-cols-3">
                            {list.data.data.map((story) => (
                                <AdminStoryCard
                                    key={story.id}
                                    story={story}
                                    now={list.dataUpdatedAt}
                                    busy={act.isPending}
                                    running={act.isPending ? act.variables.target : undefined}
                                    onEnlarge={() => setLarge(story)}
                                    onKeep={() => act.mutate({ run: () => restoreStory(story.id), done: t('kept'), target: `keep-${story.id}` })}
                                    onRemove={() => setConfirm({ kind: 'remove', story })}
                                    onBlock={() => (story.authorBlocked ? block(story) : setConfirm({ kind: 'block', story }))}
                                />
                            ))}
                        </ul>
                        </div>
                    )}
                    {!onMessages && list.data && (page > 1 || list.data.meta.total > PER_PAGE) ? (
                        <PosPagination
                            page={page}
                            perPage={PER_PAGE}
                            total={list.data.meta.total}
                            onChange={(value) => setPaging({ show, page: value })}
                        />
                    ) : null}

                    {posting ? (
                        <CentreStoryForm
                            onClose={() => setPosting(false)}
                            onPosted={() => {
                                setPosting(false);
                                void refresh();
                            }}
                        />
                    ) : null}
                    {large ? <LargePhoto story={large} onClose={() => setLarge(null)} /> : null}
                    {confirm?.kind === 'remove' ? (
                        <ConfirmationModal
                            overlay
                            danger
                            title={t('removeTitle')}
                            itemName={confirm.story.author ?? 'Biblio Squad'}
                            description={t('removeBody')}
                            submitBtnText={t('remove')}
                            isLoading={act.isPending}
                            onCancel={() => setConfirm(null)}
                            onSubmit={() => act.mutate({ run: () => removeStory(confirm.story.id), done: t('removed'), target: `remove-${confirm.story.id}` })}
                        />
                    ) : null}
                    {confirm?.kind === 'block' ? (
                        <ConfirmationModal
                            overlay
                            title={t('blockTitle')}
                            itemName={confirm.story.author ?? undefined}
                            description={t('blockBody')}
                            submitBtnText={t('block')}
                            isLoading={act.isPending}
                            onCancel={() => setConfirm(null)}
                            onSubmit={() => block(confirm.story)}
                        />
                    ) : null}
                    {confirm?.kind === 'close' ? (
                        <ConfirmationModal
                            overlay
                            title={t('closeTitle')}
                            description={t('closeBody')}
                            submitBtnText={t('closeSubmit')}
                            isLoading={act.isPending}
                            onCancel={() => setConfirm(null)}
                            onSubmit={() => switchStories(false)}
                        />
                    ) : null}
                </div>
            }
        />
    );
}
