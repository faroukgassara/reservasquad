import { describe, expect, it } from '@jest/globals';
import { bookOffset, dropBook, newTower, replayTower, TOWER, towerDuration, type Tower } from './tower.rules';

/** When book `n` is `offset` away from the middle, on its way there for the first time. */
function msAt(n: number, offset: number): number {
  const side = n % 2 ? -1 : 1;
  const speed = Math.abs(bookOffset(n, 1000) - bookOffset(n, 999)) * 1000;
  return Math.round(((offset * side + TOWER.reach) / speed) * 1000);
}

const perfect = (n: number) => msAt(n, 0);

function dropped(tower: Tower, offsets: number[]): Tower {
  return offsets.reduce((state, offset) => dropBook(state, msAt(state.books + 1, offset)).tower, tower);
}

describe('La tour de livres', () => {
  it('starts each book on one side, then the other', () => {
    expect(bookOffset(1, 0)).toBe(TOWER.reach);
    expect(bookOffset(2, 0)).toBe(-TOWER.reach);
  });

  it('swings the book from side to side without leaving its track', () => {
    const offsets = Array.from({ length: 400 }, (_, i) => bookOffset(1, i * 25));
    expect(Math.max(...offsets)).toBeLessThanOrEqual(TOWER.reach);
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(-TOWER.reach);
    expect(Math.min(...offsets)).toBeLessThan(-TOWER.reach + 5);
  });

  it('goes faster at each level, up to a limit', () => {
    const speed = (n: number) => Math.abs(bookOffset(n, 100) - bookOffset(n, 0)) * 10;
    expect(speed(1)).toBeCloseTo(165);
    expect(speed(10)).toBeCloseTo(165);
    expect(speed(11)).toBeCloseTo(189);
    expect(speed(500)).toBeCloseTo(400);
  });

  it('gives 10 points for a book, and cuts what sticks out', () => {
    const { tower, landing } = dropBook(newTower(), msAt(1, 30));
    expect(landing).toMatchObject({ points: 10, perfect: false, levelUp: false });
    expect(landing.cut).toBeCloseTo(30, 0);
    expect(tower.width).toBeCloseTo(170, 0);
    expect(tower.x).toBeCloseTo(15, 0);
    expect(tower).toMatchObject({ books: 1, score: 10, streak: 0, fallen: false });
  });

  it('gives more for perfect books in a row, 50 points at most', () => {
    let tower = newTower();
    const points: number[] = [];
    for (let n = 1; n <= 9; n++) {
      const drop = dropBook(tower, perfect(n));
      tower = drop.tower;
      points.push(drop.landing.points);
      expect(drop.landing.perfect).toBe(true);
    }
    expect(points).toEqual([15, 20, 25, 30, 35, 40, 45, 50, 50]);
    expect(tower.width).toBe(TOWER.width);
  });

  it('widens the tower again from the third perfect book in a row', () => {
    const narrow = dropped(newTower(), [60]);
    const after = [2, 3, 4].reduce<Tower[]>((states, n) => [...states, dropBook(states.at(-1)!, perfect(n)).tower], [narrow]);
    expect(after.map((state) => state.width - narrow.width)).toEqual([0, 0, 0, 8]);
  });

  it('starts a new level every 10 books, with 50 points more', () => {
    let tower = newTower();
    for (let n = 1; n <= 9; n++) tower = dropBook(tower, perfect(n)).tower;
    expect(tower.level).toBe(1);
    const { tower: next, landing } = dropBook(tower, perfect(10));
    expect(landing).toMatchObject({ levelUp: true, points: 100 });
    expect(next.level).toBe(2);
  });

  it('ends when the book misses the tower, and gives nothing for it', () => {
    const tower = dropped(newTower(), [100, 80]);
    expect(tower).toMatchObject({ books: 2, score: 20 });
    const { tower: end, landing } = dropBook(tower, msAt(3, 40));
    expect(end).toMatchObject({ books: 2, score: 20, fallen: true });
    expect(landing.points).toBe(0);
  });

  describe('playing a game again from its taps', () => {
    it('finds the same score as the game', () => {
      const taps = [msAt(1, 100), msAt(2, 80), perfect(3), msAt(4, 40)];
      const played = taps.reduce((state, ms) => dropBook(state, ms).tower, newTower());
      expect(played.fallen).toBe(true);
      expect(replayTower(taps)).toEqual(played);
    });

    it('accepts a game the student stopped, and one without any book', () => {
      expect(replayTower([perfect(1), perfect(2)])).toMatchObject({ books: 2, fallen: false });
      expect(replayTower([])).toMatchObject({ books: 0, score: 0 });
    });

    it('refuses taps no real game can have', () => {
      const fallen = [msAt(1, 100), msAt(2, 80), msAt(3, 40)];
      expect(replayTower(fallen)).toMatchObject({ books: 2, fallen: true });
      expect(replayTower([...fallen, perfect(4)])).toBeNull();
      expect(replayTower([TOWER.minTapMs - 1])).toBeNull();
      expect(replayTower([800.5])).toBeNull();
      expect(replayTower([Number.NaN])).toBeNull();
    });

    it('knows the least time a game takes', () => {
      expect(towerDuration([])).toBe(0);
      expect(towerDuration([800, 900, 700])).toBe(2400 + 2 * TOWER.pauseMs);
    });
  });
});
