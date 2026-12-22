/**
 * La tour de livres: the rules alone, without any drawing.
 *
 * The app and the server both have this file, word for word (a test compares them). The phone plays
 * the game; the server plays it again from the taps and counts the points itself.
 */
export const TOWER = {
  /** Width of the first book, on a screen 360 wide. */
  width: 200,
  /** How far the moving book goes on each side of the tower. */
  reach: 132,
  /** Dropped this close to the middle, a book is perfect. */
  perfect: 5,
  /** From this many perfect books in a row, the tower gets wider again. */
  widenFrom: 3,
  widenBy: 8,
  /** A book with less than this on the tower falls. */
  minWidth: 3,
  booksPerLevel: 10,
  /** Between a landing and the next book. */
  pauseMs: 130,
  /** A tap sooner than this after a book shows is ignored: a double tap never drops two books. */
  minTapMs: 40,
} as const;

export interface Tower {
  /** Books dropped on the first one. */
  books: number;
  /** Middle and width of the top book. */
  x: number;
  width: number;
  /** Perfect books in a row. */
  streak: number;
  score: number;
  level: number;
  fallen: boolean;
}

export interface Landing {
  /** Where the book was dropped, counted from the middle of the tower. */
  offset: number;
  /** Points won, with those of the new level. */
  points: number;
  perfect: boolean;
  /** Width that stuck out and was cut off. */
  cut: number;
  levelUp: boolean;
}

export function newTower(): Tower {
  return { books: 0, x: 0, width: TOWER.width, streak: 0, score: 0, level: 1, fallen: false };
}

/** Where book `n` (the first one to drop is 1) is after `ms`, counted from the middle of the tower. */
export function bookOffset(n: number, ms: number): number {
  const speed = Math.min(400, 165 + 24 * Math.floor((n - 1) / TOWER.booksPerLevel));
  const way = ((speed * ms) / 1000) % (4 * TOWER.reach);
  const offset = way < 2 * TOWER.reach ? way - TOWER.reach : 3 * TOWER.reach - way;
  return n % 2 ? -offset : offset;
}

/** Drops the moving book, `ms` after it showed. */
export function dropBook(tower: Tower, ms: number): { tower: Tower; landing: Landing } {
  const n = tower.books + 1;
  const offset = bookOffset(n, ms);
  const away = Math.abs(offset);
  const perfect = away <= TOWER.perfect;

  if (!perfect && away >= tower.width - TOWER.minWidth) {
    const landing = { offset, points: 0, perfect: false, cut: 0, levelUp: false };
    return { tower: { ...tower, streak: 0, fallen: true }, landing };
  }

  const streak = perfect ? tower.streak + 1 : 0;
  const levelUp = n % TOWER.booksPerLevel === 0;
  const points = (perfect ? 10 + 5 * Math.min(streak, 8) : 10) + (levelUp ? 50 : 0);
  const cut = perfect ? 0 : away;
  const widened = streak >= TOWER.widenFrom ? Math.min(TOWER.width, tower.width + TOWER.widenBy) : tower.width;
  return {
    tower: {
      books: n,
      x: perfect ? tower.x : tower.x + offset / 2,
      width: perfect ? widened : tower.width - cut,
      streak,
      score: tower.score + points,
      level: Math.floor(n / TOWER.booksPerLevel) + 1,
      fallen: false,
    },
    landing: { offset, points, perfect, cut, levelUp },
  };
}

/** Plays a game again from its taps: how long each book had been showing. Null when no real game has them. */
export function replayTower(taps: readonly number[]): Tower | null {
  let tower = newTower();
  for (const ms of taps) {
    if (tower.fallen || !Number.isInteger(ms) || ms < TOWER.minTapMs) return null;
    tower = dropBook(tower, ms).tower;
  }
  return tower;
}

/** The least time a game with these taps takes. */
export function towerDuration(taps: readonly number[]): number {
  return taps.reduce((sum, ms) => sum + ms, 0) + TOWER.pauseMs * Math.max(0, taps.length - 1);
}
