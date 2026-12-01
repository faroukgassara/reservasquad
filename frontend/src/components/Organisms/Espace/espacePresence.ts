import type { EspaceGlyphName } from '@/components/Organisms/Espace/EspaceGlyphs';
import type {
    PresenceRewardTierView,
    StudentLeaderboardEntry,
    StudentPresenceSummary,
} from '@/lib/student-api';

export type PresenceTrack = 'STAMP' | 'MONTHLY' | 'STREAK';

export interface PresenceTrackView {
    track: PresenceTrack;
    titleKey: 'stampTitle' | 'monthlyTitle' | 'streakTitle';
    hintKey: 'stampHint' | 'monthlyHint' | 'streakHint';
    glyph: EspaceGlyphName;
    /** Days counted on this track right now. */
    current: number;
    tiers: PresenceRewardTierView[];
}

export interface PresenceTierRef {
    track: PresenceTrackView;
    tier: PresenceRewardTierView;
    remaining: number;
}

export function presenceTracks(summary: StudentPresenceSummary): PresenceTrackView[] {
    const byThreshold = (tiers: PresenceRewardTierView[]) =>
        [...tiers].sort((a, b) => a.threshold - b.threshold);

    return [
        {
            track: 'STREAK',
            titleKey: 'streakTitle',
            hintKey: 'streakHint',
            glyph: 'flame',
            current: summary.currentStreak,
            tiers: byThreshold(summary.streak.tiers),
        },
        {
            track: 'MONTHLY',
            titleKey: 'monthlyTitle',
            hintKey: 'monthlyHint',
            glyph: 'calendar',
            current: summary.monthlyDays,
            tiers: byThreshold(summary.monthly.tiers),
        },
        {
            track: 'STAMP',
            titleKey: 'stampTitle',
            hintKey: 'stampHint',
            glyph: 'stamp',
            current: summary.totalDays,
            tiers: byThreshold(summary.stamp.tiers),
        },
    ];
}

export function claimableCount(summary: StudentPresenceSummary | undefined): number {
    if (!summary?.enabled) return 0;
    return presenceTracks(summary).reduce(
        (total, track) => total + track.tiers.filter((tier) => tier.claimable && !tier.claimed).length,
        0,
    );
}

/** First reward on a track the student has not reached yet. */
export function nextLockedTier(track: PresenceTrackView): PresenceRewardTierView | null {
    return track.tiers.find((tier) => !tier.claimed && !tier.claimable) ?? null;
}

/** The closest reward still out of reach, across every track. */
export function nearestChallenge(summary: StudentPresenceSummary | undefined): PresenceTierRef | null {
    if (!summary?.enabled) return null;
    let best: PresenceTierRef | null = null;
    for (const track of presenceTracks(summary)) {
        const tier = nextLockedTier(track);
        if (!tier) continue;
        const remaining = Math.max(1, tier.threshold - tier.progress);
        if (!best || remaining < best.remaining) best = { track, tier, remaining };
    }
    return best;
}

export type RivalState =
    | { kind: 'leading'; rival: StudentLeaderboardEntry | null; gap: number }
    | { kind: 'chasing'; rival: StudentLeaderboardEntry; gap: number };

/** Who sits just above the student on the board and how much it takes to pass them. */
export function rivalFor(
    entries: StudentLeaderboardEntry[],
    meClientId: string | undefined,
): RivalState | null {
    if (!meClientId) return null;
    const index = entries.findIndex((entry) => entry.clientId === meClientId);
    if (index === -1) return null;
    const me = entries[index];
    if (index === 0) {
        const second = entries[1] ?? null;
        return {
            kind: 'leading',
            rival: second,
            gap: second ? Math.round((me.value - second.value) * 1000) / 1000 : 0,
        };
    }
    const rival = entries[index - 1];
    // Exact distance: points are fractional, so "one more than the gap" no longer means anything.
    return { kind: 'chasing', rival, gap: Math.round((rival.value - me.value) * 1000) / 1000 };
}

/** "Bilel B." — the backend only ever sends the last-name initial. */
export function shortName(entry: Pick<StudentLeaderboardEntry, 'firstName' | 'lastName'>) {
    const initial = entry.lastName.trim().charAt(0);
    return initial ? `${entry.firstName} ${initial.toUpperCase()}.` : entry.firstName;
}
