import { CommonFunction } from '@/common/Function/Function';
import { Api } from '@/common/StandardApi/api';
import { ApiError } from '@/lib/api-error';
import type { ArcadeGameId } from './games';

const api = new Api();
const ROOT = '/api/student/games';

export interface GameRank {
    /** 0 bronze … 4 legend. */
    index: number;
    from: number;
    /** Points of the next rank, null at the top. */
    next: number | null;
}

export interface GameStats {
    game: ArcadeGameId;
    /** Best single game ever. */
    best: number;
    /** Every game added up. */
    points: number;
    rank: GameRank;
}

export interface Ranking {
    entries: {
        place: number;
        name: string;
        score: number;
        me: boolean;
    }[];
}

/** The best game of each student, since Monday and since the first day. */
export interface Rankings {
    week: Ranking;
    allTime: Ranking;
}

export interface GameResult {
    score: number;
    level: number;
    isRecord: boolean;
    previousRank: number;
    stats: GameStats;
    rankings: Rankings;
}

export type OralHelp = 'FIFTY' | 'SKIP' | 'TIME';

export interface OralText {
    question: string;
    answers: string[];
}

export interface OralView {
    /** Number of the question for the server. */
    step: number;
    level: number;
    fr: OralText;
    en: OralText;
    ar: OralText;
    hidden: number[];
    used: OralHelp[];
    /** Before the clock starts; negative once it runs. */
    startsInMs: number;
    timeMs: number;
}

export interface OralReply {
    right: boolean;
    late: boolean;
    /** Place of the right answer. */
    answer: number;
    points: number;
    score: number;
    next: OralView | null;
    result: GameResult | null;
}

export interface GameRun {
    runId: string;
    seed: number;
    oral: OralView | null;
}

async function read<T>(request: Promise<{ status: number; data: unknown }>): Promise<T> {
    const { status, data } = await request;
    if (status >= 300)
        throw new ApiError((data as { message?: string } | null)?.message ?? 'The game server failed', status);
    return (data as { data: T }).data;
}

const headers = () => CommonFunction.createHeaders({ withToken: true });
const get = async <T>(path: string) => read<T>(api.get(`${ROOT}${path}`, await headers()));
const post = async <T>(path: string, body: object = {}) => read<T>(api.post(`${ROOT}${path}`, body, await headers()));

export const fetchGames = () => get<{ games: GameStats[] }>('');
export const fetchRankings = (game: ArcadeGameId) => get<Rankings>(`/${game}/rankings`);
export const startGame = (game: ArcadeGameId) => post<GameRun>(`/${game}/runs`);
export const finishGame = (runId: string, taps: number[]) => post<GameResult>(`/runs/${runId}/finish`, { taps });
export const answerOral = (runId: string, step: number, choice: number | null) =>
    post<OralReply>(`/runs/${runId}/answer`, { step, choice });
export const helpOral = (runId: string, help: OralHelp) => post<OralView>(`/runs/${runId}/help`, { help });

/** The server understood and said no: asking again cannot help. */
export function isRefusal(error: unknown): boolean {
    return (
        error instanceof ApiError &&
        error.status >= 400 &&
        error.status < 500 &&
        ![401, 408, 429].includes(error.status)
    );
}

/** A request without an answer after this long is asked again. */
const PATIENCE_MS = 6_000;
const FIRST_PAUSE_MS = 700;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function noAnswer(): Promise<never> {
    await pause(PATIENCE_MS);
    throw new Error('The game server does not answer');
}

/**
 * Asks again a few times when the network fails, after a longer pause each time.
 * Only for requests the server may get twice.
 */
export async function insist<T>(request: () => Promise<T>, tries = 4, pauseMs = FIRST_PAUSE_MS): Promise<T> {
    try {
        return await Promise.race([request(), noAnswer()]);
    } catch (error) {
        if (tries <= 1 || isRefusal(error)) throw error;
        await pause(pauseMs);
        return insist(request, tries - 1, pauseMs * 2);
    }
}
