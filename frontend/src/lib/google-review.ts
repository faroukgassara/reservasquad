import { Api } from '@/common/StandardApi/api';
import { CommonFunction } from '@/common/Function/Function';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';

/** Direct Google review form for Biblio Squad. */
export const GOOGLE_REVIEW_URL = 'https://search.google.com/local/writereview?placeid=ChIJ5zCOQpnTARMRMLhkRJz935Y';

export const REVIEW_ASK_QUERY_KEY = ['student-review'];

export interface ReviewAsk {
    /** The server decides: third visit, one reminder, then a long pause. */
    ask: boolean;
    visits: number;
}

export interface ReviewStats {
    asked: number;
    openedAfterAsk: number;
    /** Everyone who opened Google from the app, asked or not. */
    opened: number;
}

const api = new Api();
const NOT_ASKED: ReviewAsk = { ask: false, visits: 0 };

/** Never fails: a question we could not check is simply not asked. */
export async function fetchReviewAsk(): Promise<ReviewAsk> {
    try {
        const res = await api.get('/api/student/review', await CommonFunction.createHeaders({ withToken: true }));
        if (res.status !== HttpStatus.SuccessOK) return NOT_ASKED;
        return (res.data as { data: ReviewAsk }).data;
    } catch {
        return NOT_ASKED;
    }
}

/** Keeps the student's answer. Runs behind the tap, so a failure is not shown to them. */
export async function saveReviewAnswer(answer: 'opened' | 'dismissed'): Promise<void> {
    try {
        await api.post(`/api/student/review/${answer}`, {}, await CommonFunction.createHeaders({ withToken: true }));
    } catch {
        // They may be asked once more; nothing is lost.
    }
}

export async function fetchReviewStats(): Promise<ReviewStats> {
    const res = await api.get('/api/review-stats', await CommonFunction.createHeaders({ withToken: true }));
    if (res.status !== HttpStatus.SuccessOK) throw new Error('Could not load the review counts');
    return (res.data as { data: ReviewStats }).data;
}
