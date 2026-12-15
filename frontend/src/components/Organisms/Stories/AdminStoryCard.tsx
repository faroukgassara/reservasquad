'use client';

import { useLocale, useTranslations } from 'next-intl';
import Badge from '@/components/Primitives/Badge/Badge';
import Button from '@/components/Primitives/Button/Button';
import { EBadgeSize, EBadgeType, EButtonSize, EButtonType } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import type { AdminStory } from '@/lib/story-api';
import StoryPhoto from './BlobImage';
import { storyAge } from './storyText';

interface IAdminStoryCard {
    story: AdminStory;
    now: number;
    busy: boolean;
    /** The action under way, as "<action>-<story id>". */
    running?: string;
    onEnlarge: () => void;
    onKeep: () => void;
    onRemove: () => void;
    onBlock: () => void;
}

export default function AdminStoryCard({ story, now, busy, running, onEnlarge, onKeep, onRemove, onBlock }: Readonly<IAdminStoryCard>) {
    const t = useTranslations('admin.stories');
    const tStories = useTranslations('espace.stories');
    const locale = useLocale();
    const reported = story.openReports.length > 0;

    return (
        <li className="flex gap-4 rounded-2xl border border-gray-200 bg-white p-4">
            <button
                type="button"
                id={`admin-story-photo-${story.id}`}
                aria-label={t('enlarge')}
                onClick={onEnlarge}
                className="relative h-48 w-27 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-[#111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
            >
                <StoryPhoto
                    scope="admin"
                    id={story.id}
                    alt={story.caption ?? ''}
                    errorText={t('photoError')}
                    className="absolute inset-0 size-full object-contain"
                />
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div>
                    {story.authorUserId && story.author ? (
                        <Link
                            href={Routes.StudentSpace.show(story.authorUserId)}
                            className="break-words text-sm font-semibold text-gray-900 hover:underline focus-visible:outline-2 focus-visible:outline-primary-500"
                        >
                            {story.author}
                        </Link>
                    ) : (
                        <p className="break-words text-sm font-semibold text-gray-900">{story.author ?? 'Biblio Squad'}</p>
                    )}
                    <p className="text-xs text-gray-500">{storyAge(story.createdAt, now, locale)}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 empty:hidden">
                    {story.hidden && !story.removed ? (
                        <Badge id={`admin-story-hidden-${story.id}`} text={t('hidden')} type={EBadgeType.warning} size={EBadgeSize.small} />
                    ) : null}
                    {story.removed ? (
                        <Badge
                            id={`admin-story-removed-${story.id}`}
                            text={story.removed === 'staff' ? t('removedByStaff') : t('removedByAuthor')}
                            type={EBadgeType.error}
                            size={EBadgeSize.small}
                        />
                    ) : null}
                    {story.authorBlocked ? (
                        <Badge id={`admin-story-blocked-${story.id}`} text={t('blockedBadge')} type={EBadgeType.error} size={EBadgeSize.small} />
                    ) : null}
                </div>
                {story.caption ? (
                    <p dir="auto" className="whitespace-pre-line break-words text-sm text-gray-800">
                        {story.caption}
                    </p>
                ) : null}
                {reported ? (
                    <ul className="rounded-xl bg-danger-25 px-3 py-2 text-sm text-danger-700">
                        {story.openReports.map(({ reason, count }) => (
                            <li key={reason}>
                                {tStories(`reason.${reason}`)} <bdi className="tabular-nums">({count})</bdi>
                            </li>
                        ))}
                    </ul>
                ) : null}
                <p className="text-xs tabular-nums text-gray-500">
                    {t('stats', { views: story.views, reactions: story.reactions })}
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                    {reported && !story.removed ? (
                        <Button
                            id={`admin-story-keep-${story.id}`}
                            type={EButtonType.secondary}
                            size={EButtonSize.small}
                            text={t('keep')}
                            disabled={busy}
                            isLoading={running === `keep-${story.id}`}
                            onClick={onKeep}
                        />
                    ) : null}
                    {story.removed && !reported ? null : (
                        <Button
                            id={`admin-story-remove-${story.id}`}
                            type={EButtonType.secondary}
                            size={EButtonSize.small}
                            text={t('remove')}
                            disabled={busy}
                            isLoading={running === `remove-${story.id}`}
                            onClick={onRemove}
                        />
                    )}
                    {story.authorClientId ? (
                        <Button
                            id={`admin-story-block-${story.id}`}
                            type={EButtonType.tertiary}
                            size={EButtonSize.small}
                            text={story.authorBlocked ? t('unblock') : t('block')}
                            disabled={busy}
                            isLoading={running === `block-${story.id}`}
                            onClick={onBlock}
                        />
                    ) : null}
                </div>
            </div>
        </li>
    );
}
