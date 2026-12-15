'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { twMerge } from 'tailwind-merge';
import Icon from '@/components/Primitives/Icon/Icon';
import ConfirmationModal from '@/components/Modals/ConfirmationModal/ConfirmationModal';
import StoryPhoto, { storyPhotoQuery } from '@/components/Organisms/Stories/BlobImage';
import { storyAge, storyErrorKey } from '@/components/Organisms/Stories/storyText';
import { useToast } from '@/contexts/ToastContext';
import { ESize, EToastType, IconComponentsEnum } from '@/Enum/Enum';
import { useDialog } from '@/hooks/useDialog';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import {
    deleteMyStory,
    markStorySeen,
    muteStoryAuthor,
    REACTION_EMOJI,
    reactToStory,
    reportStory,
    STORY_REACTIONS,
    type StoryAction,
    type StoryGroup,
    type StoryReaction,
} from '@/lib/story-api';
import EspaceStoryAvatar from './EspaceStoryAvatar';
import EspaceStoryMessageSheet from './EspaceStoryMessageSheet';
import { StoryReportSheet, StoryViewersSheet } from './EspaceStorySheets';

const HOLD_MS = 250;
const SWIPE_PX = 80;

const ACTION_HREF: Record<StoryAction, string> = {
    ROOMS: Routes.Espace.rooms,
    BUVETTE: Routes.Espace.buvette,
    WHEEL: Routes.Espace.wheel,
    PASSES: Routes.Espace.enter,
};

const roundButton =
    'flex size-11 cursor-pointer items-center justify-center rounded-full text-[#fff] hover:bg-[#fff]/15 focus-visible:outline-2 focus-visible:outline-[#fff]';

interface IEspaceStoryViewer {
    /** As they were when the viewer opened: the order must not move while reading. */
    groups: StoryGroup[];
    startKey: string;
    /** Opens on this story rather than the first new one. */
    startStoryId?: string;
    now: number;
    onClose: () => void;
}

const firstUnseen = (group: StoryGroup) => Math.max(0, group.stories.findIndex((story) => !story.seen));

/** Full screen: 5 seconds a photo, tap for the next or the one before, hold to pause, swipe down to leave. */
export default function EspaceStoryViewer({ groups: initial, startKey, startStoryId, now, onClose }: Readonly<IEspaceStoryViewer>) {
    const t = useTranslations('espace.stories');
    const tCommon = useTranslations('common');
    const locale = useLocale();
    const { openToast } = useToast();
    const queryClient = useQueryClient();

    const [groups, setGroups] = useState(initial);
    const [at, setAt] = useState(() => {
        const group = Math.max(0, initial.findIndex((item) => item.key === startKey));
        const story = initial[group].stories.findIndex((item) => item.id === startStoryId);
        return { group, story: story >= 0 ? story : firstUnseen(initial[group]) };
    });
    const [readyId, setReadyId] = useState<string | null>(null);
    const [held, setHeld] = useState(false);
    const [panel, setPanel] = useState<'report' | 'viewers' | 'delete' | 'message' | null>(null);
    const [reactions, setReactions] = useState<Record<string, StoryReaction | null>>({});
    const press = useRef<{ y: number; at: number } | null>(null);
    const skipClick = useRef(false);

    const group = groups[at.group];
    const story = group?.stories[at.story];
    const mine = group?.kind === 'me';
    const paused = held || panel !== null;

    const next = () => {
        if (at.story + 1 < group.stories.length) setAt({ group: at.group, story: at.story + 1 });
        else if (groups[at.group + 1]) setAt({ group: at.group + 1, story: firstUnseen(groups[at.group + 1]) });
        else onClose();
    };
    const previous = () => {
        if (at.story > 0) setAt({ group: at.group, story: at.story - 1 });
        else if (at.group > 0) setAt({ group: at.group - 1, story: groups[at.group - 1].stories.length - 1 });
    };
    /** Takes this story (or all of this person's) out, then shows what comes after. */
    const drop = (whole: boolean) => {
        setPanel(null);
        const left = whole ? [] : group.stories.filter((item) => item.id !== story.id);
        const list = groups.flatMap((item) => {
            if (item !== group) return [item];
            return left.length > 0 ? [{ ...item, stories: left }] : [];
        });
        if (at.story < left.length) {
            setGroups(list);
            return;
        }
        const following = left.length > 0 ? at.group + 1 : at.group;
        if (!list[following]) {
            onClose();
            return;
        }
        setGroups(list);
        setAt({ group: following, story: firstUnseen(list[following]) });
    };

    const fail = (error: unknown) =>
        openToast(tCommon('error'), t(storyErrorKey(error)), { type: EToastType.ERROR });
    const react = useMutation({
        mutationFn: (value: { id: string; reaction: StoryReaction | null; before: StoryReaction | null }) =>
            reactToStory(value.id, value.reaction),
        onError: (error, { id, before }) => {
            setReactions((all) => ({ ...all, [id]: before }));
            fail(error);
        },
    });
    const act = useMutation({
        mutationFn: ({ run }: { run: () => Promise<unknown>; done: string; whole: boolean; target: string }) => run(),
        onSuccess: (_, { done, whole }) => {
            openToast(tCommon('success'), done, { type: EToastType.SUCCESS });
            drop(whole);
        },
        onError: fail,
    });

    const storyId = story?.id;
    const nextId = group?.stories[at.story + 1]?.id ?? groups[at.group + 1]?.stories[0]?.id;
    const isReady = readyId === storyId;

    // Counted once the photo is really on screen.
    useEffect(() => {
        if (!storyId || !isReady || mine) return;
        // A missed view is not worth a message.
        markStorySeen(storyId).catch(() => undefined);
    }, [storyId, isReady, mine]);
    useEffect(() => {
        if (nextId) void queryClient.prefetchQuery(storyPhotoQuery('student', nextId));
    }, [nextId, queryClient]);
    useEffect(() => {
        const before = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = before;
        };
    }, []);

    const dialogRef = useDialog(onClose);
    if (!story) return null;

    const reaction = story.id in reactions ? reactions[story.id] : story.reaction;
    const name = mine ? t('mine') : (group.name ?? 'Biblio Squad');

    const onPointerDown = (event: PointerEvent) => {
        press.current = { y: event.clientY, at: event.timeStamp };
        skipClick.current = false;
        setHeld(true);
    };
    const onPointerUp = (event: PointerEvent) => {
        const start = press.current;
        press.current = null;
        setHeld(false);
        if (!start) return;
        const swiped = event.clientY - start.y > SWIPE_PX;
        skipClick.current = swiped || event.timeStamp - start.at > HOLD_MS;
        if (swiped) onClose();
    };
    const onPointerCancel = () => {
        press.current = null;
        setHeld(false);
    };
    const onTap = (move: () => void) => {
        if (!skipClick.current) move();
        skipClick.current = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
        if (panel || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
        const forward = (event.key === 'ArrowRight') !== (document.documentElement.dir === 'rtl');
        if (forward) next();
        else previous();
    };

    return createPortal(
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('viewerLabel', { name })}
            onKeyDown={onKeyDown}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#000] outline-none"
        >
            <div className="relative flex h-full w-full max-w-[calc(100dvh*9/16)] flex-col overflow-hidden bg-[#111] text-[#fff]">
                <StoryPhoto
                    key={story.id}
                    scope="student"
                    id={story.id}
                    alt={story.caption ?? t('photoOf', { name })}
                    errorText={t('errors.gone')}
                    onReady={() => setReadyId(story.id)}
                    className="pointer-events-none absolute inset-0 size-full select-none object-contain"
                />
                <div
                    className="absolute inset-0 flex touch-none select-none [-webkit-touch-callout:none]"
                    onPointerDown={onPointerDown}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerCancel}
                    onPointerLeave={onPointerCancel}
                    onContextMenu={(event) => event.preventDefault()}
                >
                    <button
                        type="button"
                        id="story-previous"
                        aria-label={t('previous')}
                        onClick={() => onTap(previous)}
                        className="h-full w-1/3 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#fff]"
                    />
                    <button
                        type="button"
                        id="story-next"
                        aria-label={t('next')}
                        onClick={() => onTap(next)}
                        className="h-full flex-1 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#fff]"
                    />
                </div>

                <div className="pointer-events-none relative z-10 bg-gradient-to-b from-[#000]/70 to-transparent px-3 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))]">
                    <div className="flex gap-1" aria-hidden>
                        {group.stories.map((item, index) => {
                            const current = index === at.story;
                            return (
                                <span key={item.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-[#fff]/35">
                                    <span
                                        onAnimationEnd={current ? next : undefined}
                                        style={{ animationPlayState: paused ? 'paused' : 'running' }}
                                        className={twMerge(
                                            'block h-full origin-left rounded-full bg-[#fff] rtl:origin-right',
                                            index > at.story && 'scale-x-0',
                                            current && (isReady ? 'espace-story-time' : 'scale-x-0'),
                                        )}
                                    />
                                </span>
                            );
                        })}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                        <EspaceStoryAvatar group={group} size="sm" />
                        <p className="min-w-0 flex-1 text-sm">
                            <span className="block truncate font-semibold">
                                <bdi>{name}</bdi>
                            </span>
                            <span className="block text-xs text-[#fff]/80">{storyAge(story.createdAt, now, locale)}</span>
                        </p>
                        <span className="pointer-events-auto flex">
                            {mine ? (
                                <button
                                    type="button"
                                    id="story-delete"
                                    aria-label={t('delete')}
                                    onClick={() => setPanel('delete')}
                                    className={roundButton}
                                >
                                    <Icon name={IconComponentsEnum.trash} size={ESize.md} color="text-white" />
                                </button>
                            ) : group.kind === 'student' ? (
                                <button
                                    type="button"
                                    id="story-report"
                                    aria-label={t('reportTitle')}
                                    onClick={() => setPanel('report')}
                                    className={roundButton}
                                >
                                    <Icon name={IconComponentsEnum.moreHorizontal} size={ESize.md} color="text-white" />
                                </button>
                            ) : null}
                            <button
                                type="button"
                                id="story-close"
                                aria-label={tCommon('close')}
                                onClick={onClose}
                                className={roundButton}
                            >
                                <Icon name={IconComponentsEnum.close} size={ESize.md} color="text-white" />
                            </button>
                        </span>
                    </div>
                </div>

                <div className="pointer-events-none relative z-10 mt-auto flex flex-col items-center gap-3 bg-gradient-to-t from-[#000]/75 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-12 text-center">
                    {story.hidden ? (
                        <p className="rounded-xl bg-[#000]/60 px-3 py-2 text-sm">{t('hiddenMine')}</p>
                    ) : null}
                    {story.caption ? (
                        <p dir="auto" className="max-w-full whitespace-pre-line break-words text-base font-medium">
                            {story.caption}
                        </p>
                    ) : null}
                    {story.action ? (
                        <Link
                            href={ACTION_HREF[story.action]}
                            id="story-action"
                            onClick={onClose}
                            className="pointer-events-auto flex min-h-11 items-center rounded-full bg-[#fff] px-5 text-sm font-semibold text-[#111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff]"
                        >
                            {t(`action.${story.action}`)}
                        </Link>
                    ) : null}
                    {mine ? (
                        <button
                            type="button"
                            id="story-viewers"
                            onClick={() => setPanel('viewers')}
                            className="pointer-events-auto flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[#000]/50 px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#fff]"
                        >
                            <Icon name={IconComponentsEnum.eye} size={ESize.sm} color="text-white" />
                            {t('views', { count: story.views ?? 0 })}
                        </button>
                    ) : (
                        <div className="pointer-events-auto flex items-center gap-1">
                            <div className="flex gap-1" role="group" aria-label={t('react')}>
                                {STORY_REACTIONS.map((value) => (
                                    <button
                                        key={value}
                                        type="button"
                                        id={`story-react-${value}`}
                                        aria-label={t(`reaction.${value}`)}
                                        aria-pressed={reaction === value}
                                        onClick={() => {
                                            const chosen = reaction === value ? null : value;
                                            setReactions((all) => ({ ...all, [story.id]: chosen }));
                                            react.mutate({ id: story.id, reaction: chosen, before: reaction });
                                        }}
                                        className={twMerge(
                                            'flex size-12 cursor-pointer items-center justify-center rounded-full text-2xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#fff] motion-safe:active:scale-90',
                                            reaction === value ? 'bg-[#fff]/30 ring-2 ring-[#fff]' : 'bg-[#000]/30',
                                        )}
                                    >
                                        <span aria-hidden>{REACTION_EMOJI[value]}</span>
                                    </button>
                                ))}
                            </div>
                            {group.kind === 'student' ? (
                                <button
                                    type="button"
                                    id="story-message"
                                    onClick={() => setPanel('message')}
                                    className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-[#000]/50 px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#fff]"
                                >
                                    <Icon name={IconComponentsEnum.message} size={ESize.sm} color="text-white" />
                                    {t('message')}
                                </button>
                            ) : null}
                        </div>
                    )}
                </div>

                {panel === 'report' ? (
                    <StoryReportSheet
                        name={name}
                        busy={act.isPending ? act.variables.target : null}
                        onClose={() => setPanel(null)}
                        onReport={(reason) =>
                            act.mutate({ run: () => reportStory(story.id, reason), done: t('reported'), whole: false, target: reason })
                        }
                        onMute={() =>
                            act.mutate({ run: () => muteStoryAuthor(story.id), done: t('muted', { name }), whole: true, target: 'mute' })
                        }
                    />
                ) : null}
                {panel === 'message' ? (
                    <EspaceStoryMessageSheet storyId={story.id} name={name} onClose={() => setPanel(null)} />
                ) : null}
                {panel === 'viewers' ? (
                    <StoryViewersSheet storyId={story.id} onClose={() => setPanel(null)} />
                ) : null}
            </div>
            {panel === 'delete' ? (
                <ConfirmationModal
                    overlay
                    danger
                    title={t('deleteTitle')}
                    description={t('deleteBody')}
                    submitBtnText={t('delete')}
                    isLoading={act.isPending}
                    onCancel={() => setPanel(null)}
                    onSubmit={() => act.mutate({ run: () => deleteMyStory(story.id), done: t('deleted'), whole: false, target: 'delete' })}
                />
            ) : null}
        </div>,
        document.body,
    );
}
