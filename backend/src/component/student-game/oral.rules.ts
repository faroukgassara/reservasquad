import type { OralQuestion } from './questions';

/**
 * Le grand oral: twelve questions, harder and harder. The server keeps the right answers and the clock.
 * These rules only turn one state of a game into the next; saving it is the service's work.
 */
export const ORAL = {
  levels: 12,
  timeMs: 20_000,
  /** What « +10 s » adds. */
  extraMs: 10_000,
  /** The jury shows its signs first: the clock of the next question starts after that. */
  revealMs: 1_900,
  /** An answer may travel this long on a slow network. */
  graceMs: 3_000,
} as const;

export const ORAL_HELPS = ['FIFTY', 'SKIP', 'TIME'] as const;
export type OralHelp = (typeof ORAL_HELPS)[number];

export interface OralOutcome {
  /** The question it answers. */
  step: number;
  right: boolean;
  /** No answer in time. */
  late: boolean;
  /** Place of the right answer, as shown. */
  answer: number;
  points: number;
}

/** Saved with the game, as JSON. */
export interface OralState {
  /** For each level, the question to ask and the one kept for « Passer ». */
  plan: [string, string][];
  /** Levels passed. */
  passed: number;
  /** Counts the questions shown, so an answer sent twice is never taken for the next question. */
  step: number;
  /** The question on screen, and its answers in the order shown (0 is the right one). */
  question: string;
  order: number[];
  /** Places hidden by 50/50. */
  hidden: number[];
  /** When its clock starts, and how long it runs. */
  startsAt: number;
  timeMs: number;
  used: OralHelp[];
  /** Every question shown, to ask others in the next games. */
  asked: string[];
  last: OralOutcome | null;
  over: boolean;
}

type Random = () => number;

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

/**
 * Two questions for each level. `recent` lists the questions this student had in the last games, the newest
 * first: they come back only when nothing new is left, the oldest first.
 */
export function planOral(questions: readonly OralQuestion[], recent: readonly string[], random: Random): [string, string][] {
  return Array.from({ length: ORAL.levels }, (_, i) => {
    const pool = shuffled(questions.filter((question) => question.level === i + 1).map(({ id }) => id), random);
    const fresh = pool.filter((id) => !recent.includes(id));
    const seen = pool.filter((id) => recent.includes(id)).sort((a, b) => recent.indexOf(b) - recent.indexOf(a));
    const [first, spare] = [...fresh, ...seen];
    return [first, spare];
  });
}

function show(state: OralState, question: string, startsAt: number, random: Random): OralState {
  return {
    ...state,
    step: state.step + 1,
    question,
    order: shuffled([0, 1, 2, 3], random),
    hidden: [],
    startsAt,
    timeMs: ORAL.timeMs,
    asked: [...state.asked, question],
  };
}

export function startOral(plan: [string, string][], now: number, random: Random): OralState {
  const empty: OralState = {
    plan, passed: 0, step: 0, question: '', order: [], hidden: [], startsAt: now, timeMs: 0, used: [], asked: [], last: null, over: false,
  };
  return show(empty, plan[0][0], now, random);
}

/** 100 points a level, and up to half as much again for a quick answer. */
export function oralPoints(level: number, leftMs: number): number {
  const speed = Math.min(1, Math.max(0, leftMs / ORAL.timeMs));
  return 100 * level + Math.round((50 * level * speed) / 10) * 10;
}

/** The student chose the answer at place `choice`, or let the time run out (null). */
export function answerOral(state: OralState, choice: number | null, now: number, random: Random): OralState {
  const answer = state.order.indexOf(0);
  const leftMs = state.startsAt + state.timeMs - now;
  const late = choice === null || leftMs < -ORAL.graceMs;
  const { step } = state;
  if (late || choice !== answer) return { ...state, last: { step, right: false, late, answer, points: 0 }, over: true };

  const passed = state.passed + 1;
  const next = { ...state, passed, last: { step, right: true, late: false, answer, points: oralPoints(passed, leftMs) } };
  if (passed === ORAL.levels) return { ...next, over: true };
  return show(next, state.plan[passed][0], now + ORAL.revealMs, random);
}

/** Uses a help. Asking for one twice changes nothing: the first request may have been lost on its way back. */
export function helpOral(state: OralState, help: OralHelp, now: number, random: Random): OralState {
  if (state.over || state.used.includes(help)) return state;
  const next = { ...state, used: [...state.used, help] };
  if (help === 'TIME') return { ...next, timeMs: state.timeMs + ORAL.extraMs };
  if (help === 'SKIP') return show(next, state.plan[state.passed][1], now, random);
  const wrong = [0, 1, 2, 3].filter((place) => state.order[place] !== 0);
  return { ...next, hidden: shuffled(wrong, random).slice(0, 2).sort() };
}

export interface OralText {
  question: string;
  answers: string[];
}

/** What the phone gets: everything but the right answer. */
export interface OralView {
  step: number;
  level: number;
  fr: OralText;
  en: OralText;
  ar: OralText;
  hidden: number[];
  used: OralHelp[];
  /** Time before the clock starts: negative once it runs. */
  startsInMs: number;
  timeMs: number;
}

export function viewOral(state: OralState, question: OralQuestion, now: number): OralView {
  const inOrder = ([text, ...answers]: readonly string[]): OralText => ({
    question: text,
    answers: state.order.map((answer) => answers[answer]),
  });
  return {
    step: state.step,
    level: state.passed + 1,
    fr: inOrder(question.fr),
    en: inOrder(question.en),
    ar: inOrder(question.ar),
    hidden: state.hidden,
    used: state.used,
    startsInMs: state.startsAt - now,
    timeMs: state.timeMs,
  };
}
