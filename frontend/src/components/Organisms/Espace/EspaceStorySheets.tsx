'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import { ESize } from '@/Enum/Enum';
import { fetchStoryViewers, REACTION_EMOJI, STORY_REASONS, type StoryReason } from '@/lib/story-api';
import EspaceAvatar from './EspaceAvatar';
import EspaceSheet, { sheetRowClass } from './EspaceSheet';

interface IReportSheet {
    name: string;
    /** What is being sent: a reason or "mute". Null when nothing is. */
    busy: string | null;
    onReport: (reason: StoryReason) => void;
    onMute: () => void;
    onClose: () => void;
}

export function StoryReportSheet({ name, busy, onReport, onMute, onClose }: Readonly<IReportSheet>) {
    const t = useTranslations('espace.stories');
    return (
        <EspaceSheet title={t('reportTitle')} onClose={onClose}>
            <p className="mt-1 text-sm text-gray-600">{t('reportPrivate')}</p>
            <div className="mt-2">
                {STORY_REASONS.map((reason) => (
                    <button
                        key={reason}
                        type="button"
                        id={`story-report-${reason}`}
                        disabled={busy !== null}
                        onClick={() => onReport(reason)}
                        className={sheetRowClass}
                    >
                        {t(`reason.${reason}`)}
                        {busy === reason ? <Spinner size={ESize.sm} color="text-primary-500" className="ms-auto" /> : null}
                    </button>
                ))}
                <div className="mt-2 border-t border-gray-200 pt-2">
                    <button type="button" id="story-mute" disabled={busy !== null} onClick={onMute} className={sheetRowClass}>
                        {t('mute', { name })}
                        {busy === 'mute' ? <Spinner size={ESize.sm} color="text-primary-500" className="ms-auto" /> : null}
                    </button>
                </div>
            </div>
        </EspaceSheet>
    );
}

export function StoryViewersSheet({ storyId, onClose }: Readonly<{ storyId: string; onClose: () => void }>) {
    const t = useTranslations('espace.stories');
    const { data, isError, refetch } = useQuery({
        queryKey: ['story-viewers', storyId],
        queryFn: () => fetchStoryViewers(storyId),
    });
    return (
        <EspaceSheet title={t('viewersTitle')} onClose={onClose}>
            {isError ? (
                <ErrorState onRetry={() => void refetch()} />
            ) : !data ? (
                <Skeleton className="mt-3 h-12 w-full rounded-xl" />
            ) : data.length === 0 ? (
                <p className="py-4 text-sm text-gray-600">{t('noViewers')}</p>
            ) : (
                <ul className="mt-2">
                    {data.map((viewer, index) => (
                        <li key={index} className="flex min-h-12 items-center gap-3 py-1">
                            <EspaceAvatar firstName={viewer.name} imageUrl={viewer.imageUrl} size="sm" />
                            <span className="min-w-0 flex-1 truncate text-sm text-gray-900">
                                <bdi>{viewer.name}</bdi>
                            </span>
                            {viewer.reaction ? (
                                <span className="text-xl" role="img" aria-label={t(`reaction.${viewer.reaction}`)}>
                                    {REACTION_EMOJI[viewer.reaction]}
                                </span>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </EspaceSheet>
    );
}
