import { describe, expect, it } from '@jest/globals';
import { answerOral, helpOral, ORAL, oralPoints, planOral, startOral, viewOral, type OralState } from './oral.rules';
import type { OralQuestion } from './questions';

const text = (id: string) => [`${id}?`, `${id} yes`, `${id} a`, `${id} b`, `${id} c`] as const;

/** Three questions for each level: "1a", "1b", "1c", "2a"… */
const BANK: OralQuestion[] = Array.from({ length: ORAL.levels }, (_, i) => i + 1).flatMap((level) =>
  ['a', 'b', 'c'].map((letter) => {
    const id = `${level}${letter}`;
    return { id, level, fr: text(id), en: text(id), ar: text(id) };
  }),
);
const NOW = 1_000_000;

const start = (now = NOW) => startOral(planOral(BANK, [], Math.random), now, Math.random);
const rightPlace = (state: OralState) => state.order.indexOf(0);
const wrongPlace = (state: OralState) => state.order.findIndex((answer) => answer !== 0);
/** Answers right, `after` ms once the clock has started. */
const right = (state: OralState, after = 0) => answerOral(state, rightPlace(state), state.startsAt + after, Math.random);
const passed = (levels: number) => Array.from({ length: levels }).reduce<OralState>((state) => right(state), start());

describe('Le grand oral', () => {
  describe('choosing the questions', () => {
    it('takes two different questions of the right level for each of the 12 levels', () => {
      const plan = planOral(BANK, [], Math.random);
      expect(plan).toHaveLength(12);
      plan.forEach(([first, spare], i) => {
        expect(first).not.toBe(spare);
        for (const id of [first, spare]) expect(BANK.find((q) => q.id === id).level).toBe(i + 1);
      });
    });

    it('asks first what the student has not seen in the last games', () => {
      for (let i = 0; i < 20; i++) expect(planOral(BANK, ['1b', '1c'], Math.random)[0][0]).toBe('1a');
    });

    it('comes back to the question seen the longest ago when all were seen', () => {
      const [[first, spare]] = planOral(BANK, ['1b', '1a', '1c'], Math.random);
      expect([first, spare]).toEqual(['1c', '1a']);
    });
  });

  it('starts at level 1 with the four answers mixed', () => {
    const state = start();
    expect(state).toMatchObject({ passed: 0, step: 1, startsAt: NOW, timeMs: 20_000, over: false, used: [] });
    expect([...state.order].sort()).toEqual([0, 1, 2, 3]);
    const places = new Set(Array.from({ length: 60 }, () => rightPlace(start())));
    expect(places.size).toBe(4);
  });

  it('gives more points at each level, and up to half as much again for speed', () => {
    expect(oralPoints(1, 20_000)).toBe(150);
    expect(oralPoints(1, 0)).toBe(100);
    expect(oralPoints(12, 20_000)).toBe(1800);
    expect(oralPoints(4, 10_000)).toBe(500);
    // « +10 s » gives time, not points.
    expect(oralPoints(1, 30_000)).toBe(150);
  });

  it('goes to the next level after a right answer, once the jury has shown its signs', () => {
    const state = start();
    const next = right(state, 10_000);
    expect(next.last).toEqual({ step: 1, right: true, late: false, answer: rightPlace(state), points: 130 });
    expect(next).toMatchObject({ passed: 1, step: 2, over: false, hidden: [] });
    expect(next.startsAt).toBe(NOW + 10_000 + ORAL.revealMs);
    expect(next.asked).toEqual([state.question, next.question]);
  });

  it('ends on a wrong answer, and tells the right one', () => {
    const state = passed(3);
    const end = answerOral(state, wrongPlace(state), state.startsAt + 5000, Math.random);
    expect(end.last).toEqual({ step: 4, right: false, late: false, answer: rightPlace(state), points: 0 });
    expect(end).toMatchObject({ passed: 3, over: true });
  });

  it('ends when there is no answer', () => {
    const state = start();
    const end = answerOral(state, null, NOW + 20_000, Math.random);
    expect(end.last).toMatchObject({ right: false, late: true, points: 0 });
    expect(end.over).toBe(true);
  });

  it('accepts an answer that travelled slowly, and refuses one that comes too late', () => {
    const limit = ORAL.timeMs + ORAL.graceMs;
    expect(right(start(), limit).last).toMatchObject({ right: true, points: 100 });
    expect(right(start(), limit + 1).last).toMatchObject({ right: false, late: true });
  });

  it('ends after the twelfth level', () => {
    const end = passed(12);
    expect(end).toMatchObject({ passed: 12, over: true });
    expect(end.last.right).toBe(true);
    expect(end.asked).toHaveLength(12);
  });

  describe('helps', () => {
    it('50/50 hides two wrong answers, for this question only', () => {
      const state = start();
      const helped = helpOral(state, 'FIFTY', NOW, Math.random);
      expect(helped.hidden).toHaveLength(2);
      expect(helped.hidden).not.toContain(rightPlace(state));
      expect(right(helped).hidden).toEqual([]);
    });

    it('« Passer » asks another question of the same level, with its own 20 seconds', () => {
      const state = helpOral(passed(2), 'FIFTY', NOW, Math.random);
      const other = helpOral(state, 'SKIP', NOW + 9000, Math.random);
      expect(other.question).not.toBe(state.question);
      expect(BANK.find((q) => q.id === other.question).level).toBe(3);
      expect(other).toMatchObject({ passed: 2, step: state.step + 1, startsAt: NOW + 9000, timeMs: 20_000, hidden: [] });
      expect(other.asked).toContain(other.question);
    });

    it('gives 10 seconds more', () => {
      const helped = helpOral(start(), 'TIME', NOW + 15_000, Math.random);
      expect(helped.timeMs).toBe(30_000);
      expect(right(helped, 29_000).last.right).toBe(true);
    });

    it('gives each help once, and none after the end', () => {
      const once = helpOral(start(), 'TIME', NOW, Math.random);
      expect(helpOral(once, 'TIME', NOW, Math.random)).toEqual(once);
      const end = answerOral(start(), null, NOW, Math.random);
      expect(helpOral(end, 'SKIP', NOW, Math.random)).toEqual(end);
    });
  });

  it('shows the question and its answers in the order drawn, never which one is right', () => {
    const state = helpOral(start(), 'FIFTY', NOW, Math.random);
    const question = BANK.find((q) => q.id === state.question);
    const view = viewOral(state, question, NOW + 4000);
    expect(view.fr.question).toBe(question.fr[0]);
    expect(view.fr.answers[rightPlace(state)]).toBe(question.fr[1]);
    expect([...view.ar.answers].sort()).toEqual([...question.ar.slice(1)].sort());
    expect(view).toMatchObject({ step: 1, level: 1, startsInMs: -4000, timeMs: 20_000, used: ['FIFTY'] });
    expect(JSON.stringify(view)).not.toContain('order');
  });
});
