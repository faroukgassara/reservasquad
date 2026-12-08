import { describe, expect, it } from '@jest/globals';
import { drawSlice, freeSpinState, parseSlices, wheelProblem, type WheelSlice } from './student-wheel.rules';

const slices: WheelSlice[] = [
  { key: 'a', label: 'Rien', kind: 'nothing', percent: 70 },
  { key: 'b', label: '5 points', kind: 'points', percent: 29.5, points: 5 },
  { key: 'c', label: 'Café', kind: 'buvette', percent: 0.5, productId: 'p1' },
  { key: 'd', label: 'Pass', kind: 'pass', percent: 0, productId: 'p2' },
];

describe('drawSlice', () => {
  it('follows the percentages, including their edges', () => {
    expect(drawSlice(slices, 0).key).toBe('a');
    expect(drawSlice(slices, 69.999).key).toBe('a');
    expect(drawSlice(slices, 70).key).toBe('b');
    expect(drawSlice(slices, 99.499).key).toBe('b');
    expect(drawSlice(slices, 99.5).key).toBe('c');
    expect(drawSlice(slices, 99.999).key).toBe('c');
  });

  it('never gives a 0% slice', () => {
    for (let roll = 0; roll < 100; roll += 0.25) expect(drawSlice(slices, roll).key).not.toBe('d');
  });
});

describe('wheelProblem', () => {
  it('accepts a complete wheel', () => {
    expect(wheelProblem(slices)).toBeNull();
  });

  it('wants percentages totalling 100', () => {
    expect(wheelProblem([slices[0], slices[1]])).toMatch(/total 100/);
  });

  it('wants a "nothing" slice when a product can be won', () => {
    expect(
      wheelProblem([
        { ...slices[1], percent: 50 },
        { ...slices[2], percent: 50 },
      ]),
    ).toMatch(/nothing/);
  });

  it('drops incomplete slices', () => {
    expect(
      parseSlices([
        { key: 'x', label: 'Points', kind: 'points', percent: 10 },
        { key: 'y', label: 'Café', kind: 'buvette', percent: 10 },
        { key: 'z', label: 'Rien', kind: 'nothing', percent: 10 },
      ]).map((s) => s.key),
    ).toEqual(['z']);
  });
});

describe('freeSpinState', () => {
  const start = new Date('2026-12-08T10:00:00Z');
  const at = (hours: number) => new Date(start.getTime() + hours * 3_600_000);

  it('gives all free spins to a new student', () => {
    expect(freeSpinState(3, null, start)).toEqual({ left: 3, nextFreeAt: null, windowStartedAt: start });
  });

  it('counts down inside the 24 h window', () => {
    expect(freeSpinState(3, { startedAt: start, used: 1 }, at(5))).toMatchObject({ left: 2, nextFreeAt: null });
    expect(freeSpinState(3, { startedAt: start, used: 3 }, at(5))).toMatchObject({ left: 0, nextFreeAt: at(24) });
  });

  it('gives them all back 24 h after the first one', () => {
    expect(freeSpinState(3, { startedAt: start, used: 3 }, at(24))).toEqual({
      left: 3,
      nextFreeAt: null,
      windowStartedAt: at(24),
    });
  });
});
