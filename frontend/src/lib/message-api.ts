import { Api } from '@/common/StandardApi/api';
import { authHeaders, unwrap, type StoryReason } from '@/lib/story-api';

const api = new Api();

export const MESSAGE_MAX = 1000;
export const MESSAGE_REASONS = ['RUDE', 'OTHER'] as const satisfies readonly StoryReason[];
export type MessageReason = (typeof MESSAGE_REASONS)[number];

/** Why nothing can be sent now. */
export type WriteRefusal = 'closed' | 'stopped' | 'off' | 'unavailable';

interface ConversationSummary {
    id: string;
    /** First name and one initial. */
    name: string;
    imageUrl: string | null;
    /** request: they wrote and wait for me; waiting: I wrote and wait for them. */
    state: 'open' | 'request' | 'waiting';
}

export interface Conversation extends ConversationSummary {
    lastText: string;
    lastMine: boolean;
    lastMessageAt: string;
    unread: number;
}

export interface MessagesOverview {
    open: boolean;
    stopped: boolean;
    accepts: boolean;
    conversations: Conversation[];
    blocked: { id: string; name: string }[];
}

export interface ChatMessage {
    id: string;
    text: string;
    sentAt: string;
    mine: boolean;
    /** Written as an answer to a story. */
    aboutStory: boolean;
}

export interface Thread extends ConversationSummary {
    cannotWrite: WriteRefusal | null;
    hasMore: boolean;
    messages: ChatMessage[];
}

export interface WriteCheck {
    name: string;
    state: 'ready' | 'waiting' | WriteRefusal;
    conversationId: string | null;
    isNew: boolean;
}

export const MESSAGES_QUERY_KEY = ['student-messages'] as const;
export const ADMIN_MESSAGES_QUERY_KEY = ['admin-messages'] as const;

const STUDENT = '/api/student/conversations';
const ADMIN = '/api/student-space/messages';

const get = async <T>(path: string) => unwrap<T>(await api.get(path, await authHeaders()));
const post = async <T = null>(path: string, body: object = {}) => unwrap<T>(await api.post(path, body, await authHeaders()));
const patch = async <T = null>(path: string, body: object) => unwrap<T>(await api.patch(path, body, await authHeaders()));

export const fetchMessages = () => get<MessagesOverview>(STUDENT);
export const fetchUnreadMessages = () => get<{ count: number }>(`${STUDENT}/unread`);
export const fetchThread = (id: string, before?: string) =>
    get<Thread>(`${STUDENT}/${id}${before ? `?before=${before}` : ''}`);
export const checkStoryReply = (storyId: string) => get<WriteCheck>(`${STUDENT}/stories/${storyId}`);

type Sent = { id: string; conversationId: string };
export const replyToStory = (storyId: string, text: string) => post<Sent>(`${STUDENT}/stories/${storyId}`, { text });
export const sendMessage = (id: string, text: string) => post<Sent>(`${STUDENT}/${id}`, { text });
export const readMessages = (id: string, messageId: string) => post(`${STUDENT}/${id}/read`, { messageId });
export const acceptRequest = (id: string) => post(`${STUDENT}/${id}/accept`);
export const declineRequest = (id: string) => post(`${STUDENT}/${id}/decline`);
export const blockPerson = (id: string) => post(`${STUDENT}/${id}/block`);
export const unblockPerson = (blockId: string) => post(`${STUDENT}/blocks/${blockId}/remove`);
export const setAcceptsMessages = (accepts: boolean) => post(`${STUDENT}/settings`, { accepts });
export const reportMessage = (id: string, messageId: string, reason: MessageReason) =>
    post(`${STUDENT}/${id}/report`, { messageId, reason });

export interface MessageReport {
    id: string;
    reason: StoryReason;
    createdAt: string;
    reporter: string;
    sender: string;
    senderClientId: string;
    senderBlocked: boolean;
}

export interface ReportedMessage {
    id: string;
    text: string;
    sentAt: string;
    fromSender: boolean;
    reported: boolean;
}

export const fetchMessageSummary = () => get<{ open: boolean; reported: number }>(`${ADMIN}/summary`);
export const fetchMessageReports = () => get<MessageReport[]>(`${ADMIN}/reports`);
export const openMessageReport = (id: string) => post<{ messages: ReportedMessage[] }>(`${ADMIN}/reports/${id}/open`);
export const closeMessageReport = (id: string) => post(`${ADMIN}/reports/${id}/close`);
export const setMessagesOpen = (open: boolean) => patch(`${ADMIN}/settings`, { open });
export const setMessageAuthorBlocked = (clientId: string, blocked: boolean) =>
    patch(`${ADMIN}/authors/${clientId}`, { blocked });

/** Server refusals shown in the reader's language; the rest gets a general message. */
const REFUSALS: [start: string, key: 'closed' | 'stopped' | 'off' | 'unavailable' | 'waiting' | 'people' | 'fast' | 'reports' | 'gone'][] = [
    ['Messages are closed', 'closed'],
    ['You can no longer write', 'stopped'],
    ['Turn your messages on', 'off'],
    ['This student does not receive', 'unavailable'],
    ['Wait for their answer', 'waiting'],
    ['You can write to', 'people'],
    ['Too many messages', 'fast'],
    ['Too many reports', 'reports'],
    ['Conversation not found', 'gone'],
    ['Story not found', 'gone'],
];

export function messageErrorKey(error: unknown) {
    const message = error instanceof Error ? error.message : '';
    return `errors.${REFUSALS.find(([start]) => message.startsWith(start))?.[1] ?? 'failed'}` as const;
}
