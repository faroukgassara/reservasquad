import { ApiError } from '@/lib/api-error';
import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

const api = new Api();

export const CAPTION_MAX = 120;
export const STORY_REACTIONS = ['HEART', 'FIRE', 'LAUGH', 'CLAP'] as const;
export type StoryReaction = (typeof STORY_REACTIONS)[number];
export const REACTION_EMOJI: Record<StoryReaction, string> = { HEART: '❤️', FIRE: '🔥', LAUGH: '😂', CLAP: '👏' };
export const STORY_REASONS = ['SHOWS_ME', 'RUDE', 'OTHER'] as const;
export type StoryReason = (typeof STORY_REASONS)[number];
export const STORY_ACTIONS = ['ROOMS', 'BUVETTE', 'WHEEL', 'PASSES'] as const;
export type StoryAction = (typeof STORY_ACTIONS)[number];

export interface Story {
    id: string;
    caption: string | null;
    action: StoryAction | null;
    createdAt: string;
    expiresAt: string;
    seen: boolean;
    reaction: StoryReaction | null;
    /** My own stories only. */
    views?: number;
    /** Mine, hidden by reports until the centre decides. */
    hidden?: boolean;
}

export interface StoryGroup {
    kind: 'centre' | 'me' | 'student';
    key: string;
    /** First name and one initial; null for the centre. */
    name: string | null;
    imageUrl: string | null;
    seen: boolean;
    stories: Story[];
}

export interface StoryFeed {
    canPost: boolean;
    blocked: boolean;
    postsLeft: number;
    mutedCount: number;
    groups: StoryGroup[];
}

export interface StoryViewer {
    name: string;
    imageUrl: string | null;
    reaction: StoryReaction | null;
}

export type StoryShow = 'live' | 'reported' | 'ended';

export interface AdminStory {
    id: string;
    author: string | null;
    authorClientId: string | null;
    authorUserId: string | null;
    authorBlocked: boolean;
    caption: string | null;
    action: StoryAction | null;
    createdAt: string;
    expiresAt: string;
    hidden: boolean;
    removed: 'staff' | 'author' | null;
    views: number;
    reactions: number;
    openReports: { reason: StoryReason; count: number }[];
}

export interface StorySummary {
    studentsCanPost: boolean;
    live: number;
    reported: number;
}

export const STORIES_QUERY_KEY = ['student-stories'] as const;
export const ADMIN_STORIES_QUERY_KEY = ['admin-stories'] as const;

export function unwrap<T>(res: { status: number; data: unknown }): T {
    if (res.status !== HttpStatus.SuccessOK && res.status !== HttpStatus.SuccessCreated) {
        const body = res.data as { error?: string; message?: string | string[] } | null;
        const detail = Array.isArray(body?.message) ? body.message.join(' · ') : body?.message;
        throw new ApiError(detail || body?.error || 'Stories are unavailable', res.status);
    }
    return (res.data as { data: T }).data;
}

export const authHeaders = () => CommonFunction.createHeaders({ withToken: true });

async function postForm<T>(path: string, photo: Blob, fields: Record<string, string | undefined>): Promise<T> {
    const form = new FormData();
    form.append('file', photo, 'story.jpg');
    for (const [key, value] of Object.entries(fields)) if (value) form.append(key, value);
    return unwrap<T>(
        await api.post(path, form, await CommonFunction.createHeaders({ withToken: true, contentType: null })),
    );
}

const STUDENT = '/api/student/stories';
const ADMIN = '/api/student-space/stories';

export const fetchStories = async () => unwrap<StoryFeed>(await api.get(STUDENT, await authHeaders()));
export const storiesQuery = { queryKey: STORIES_QUERY_KEY, queryFn: fetchStories, retry: false };

/** The story a bubble opens on: the first new one, or the first. */
export const firstUnseen = (group: StoryGroup) => Math.max(0, group.stories.findIndex((story) => !story.seen));

export const postStory = (photo: Blob, body: { caption: string }) =>
    postForm<{ id: string }>(STUDENT, photo, {
        caption: body.caption,
    });

const storyPost = async (path: string, body: object = {}) =>
    unwrap<null>(await api.post(`${STUDENT}/${path}`, body, await authHeaders()));

export const markStorySeen = (id: string) => storyPost(`${id}/seen`);
export const reactToStory = (id: string, reaction: StoryReaction | null) => storyPost(`${id}/react`, { reaction });
export const reportStory = (id: string, reason: StoryReason) => storyPost(`${id}/report`, { reason });
export const muteStoryAuthor = (id: string) => storyPost(`${id}/mute`);
export const unmuteAllStories = () => storyPost('unmute');
export const deleteMyStory = (id: string) => storyPost(`${id}/remove`);

export interface ArchivedStory {
    id: string;
    caption: string | null;
    createdAt: string;
    live: boolean;
    hidden: boolean;
    views: number;
    reactions: number;
}

export const fetchStoryArchive = async (page: number) =>
    unwrap<{ data: ArchivedStory[]; meta: { total: number; page: number; perPage: number } }>(
        await api.get(`${STUDENT}/archive?page=${page}`, await authHeaders()),
    );

export const fetchStoryViewers = async (id: string) =>
    unwrap<StoryViewer[]>(await api.get(`${STUDENT}/${id}/viewers`, await authHeaders()));

export type StoryPhotoScope = 'student' | 'admin';

export async function fetchStoryPhoto(scope: StoryPhotoScope, id: string): Promise<Blob> {
    const res = await api.getBlob(`${scope === 'admin' ? ADMIN : STUDENT}/${id}/photo`, await authHeaders());
    if (!(res instanceof Blob)) throw new Error('Story not found');
    return res;
}

export const fetchStorySummary = async () =>
    unwrap<StorySummary>(await api.get(`${ADMIN}/summary`, await authHeaders()));

export async function fetchAdminStories(params: { show: StoryShow; page: number; perPage: number }) {
    const query = new URLSearchParams({
        show: params.show,
        page: String(params.page),
        perPage: String(params.perPage),
    });
    return unwrap<{ data: AdminStory[]; meta: { total: number } }>(
        await api.get(`${ADMIN}?${query.toString()}`, await authHeaders()),
    );
}

export const postCentreStory = (
    photo: Blob,
    body: { caption: string; action: StoryAction | ''; notify: boolean },
) =>
    postForm<{ id: string }>(ADMIN, photo, {
        caption: body.caption,
        action: body.action || undefined,
        notify: body.notify ? 'true' : undefined,
    });

const adminPost = async (path: string) => unwrap<null>(await api.post(`${ADMIN}/${path}`, {}, await authHeaders()));
export const removeStory = (id: string) => adminPost(`${id}/remove`);
export const restoreStory = (id: string) => adminPost(`${id}/restore`);

export const setStoriesOpen = async (studentsCanPost: boolean) =>
    unwrap<StorySummary>(await api.patch(`${ADMIN}/settings`, { studentsCanPost }, await authHeaders()));

export const setStoryAuthorBlocked = async (clientId: string, blocked: boolean) =>
    unwrap<null>(await api.patch(`${ADMIN}/authors/${clientId}`, { blocked }, await authHeaders()));
