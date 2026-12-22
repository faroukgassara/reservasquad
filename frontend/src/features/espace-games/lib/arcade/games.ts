import type { MessageKey } from '../i18n';

/** The ranked games, as the server names them. */
export type ArcadeGameId = 'BOOK_TOWER' | 'GRAND_ORAL';

export interface ArcadeGame {
    id: ArcadeGameId;
    slug: string;
    title: MessageKey;
    description: MessageKey;
    /** How to play and win points, one line each. */
    rules: readonly MessageKey[];
}

/** Each one also needs a page at `app/[locale]/(espace)/espace/games/<slug>/page.tsx`. */
export const ARCADE_GAMES = [
    {
        id: 'BOOK_TOWER',
        slug: 'tour-de-livres',
        title: 'towerTitle',
        description: 'towerDescription',
        rules: ['towerRuleCut', 'towerRulePerfect', 'towerRuleLevel'],
    },
    {
        id: 'GRAND_ORAL',
        slug: 'grand-oral',
        title: 'oralTitle',
        description: 'oralDescription',
        rules: ['oralRulePoints', 'oralRuleHelps', 'oralRuleEnd'],
    },
] as const satisfies readonly ArcadeGame[];

export function getArcadeGame(id: ArcadeGameId): ArcadeGame {
    return ARCADE_GAMES.find((game) => game.id === id)!;
}
