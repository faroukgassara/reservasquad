/**
 * Tunisian Chkobba (Scopa-family) rules.
 *
 * Deck: 40 French-suited cards — 1–7, Dame(8), Valet(9), Roi(10) × ♠♥♦♣.
 * Internal suit ids: denari=♦, coppe=♥, spade=♠, bastoni=♣ (Italian names kept
 * for scoring: dīnārī / sabʿa l-ḥayya = ♦7).
 * Capture: match one table card, or a sum of table cards equal to the played value.
 * Emptying the table is a chkobba (+1). Last capture of the round takes leftover
 * table cards (not a chkobba). Score per round: cartes, déniers, 7 de carreau,
 * premiera, plus chkobbas. Match target: 21.
 */

export type Suit = "denari" | "coppe" | "spade" | "bastoni";
/** 1=As … 7, 8=Dame, 9=Valet, 10=Roi — also the capture value. */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export type PlayerCount = 2 | 4;
export type TeamIndex = 0 | 1;

export interface ChkobbaMove {
  /** Index in the active player's hand. */
  handIndex: number;
  /** Indices on the table to capture (empty = drop the card). */
  take: number[];
}

export interface RoundBreakdown {
  chkobbas: [number, number];
  cartes: TeamIndex | null;
  denari: TeamIndex | null;
  settebello: TeamIndex | null;
  premiera: TeamIndex | null;
  points: [number, number];
}

export type ChkobbaPhase = "playing" | "roundEnd" | "matchEnd";

export interface ChkobbaState {
  playerCount: PlayerCount;
  /** Match scores (teams). */
  matchScore: [number, number];
  matchTarget: number;
  deck: Card[];
  table: Card[];
  hands: Card[][];
  /** Captured piles per seat (partners merge for scoring). */
  captures: Card[][];
  /** Chkobbas scored this round per team. */
  chkobbas: [number, number];
  turn: number;
  /** Seat that made the last capture this round (−1 none). */
  lastCaptureSeat: number;
  phase: ChkobbaPhase;
  round: number;
  lastBreakdown: RoundBreakdown | null;
  winner: TeamIndex | null;
  /** Seed used for this deal (online sync). */
  seed: number;
}

export const SUITS: readonly Suit[] = ["denari", "coppe", "spade", "bastoni"];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const MATCH_TARGET = 21;

export function teamOf(seat: number, _playerCount: PlayerCount): TeamIndex {
  return (seat % 2) as TeamIndex;
}

export function partnerSeat(seat: number, playerCount: PlayerCount): number | null {
  if (playerCount === 2) return null;
  return (seat + 2) % 4;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[], random: () => number = Math.random): Card[] {
  const next = [...deck];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/** Premiera rank weights (Scopa / Tunisian house). */
const PREMIERA_WEIGHT: Record<Rank, number> = {
  7: 21,
  6: 18,
  1: 16,
  5: 15,
  4: 14,
  3: 13,
  2: 12,
  10: 10,
  9: 10,
  8: 10,
};

export function captureValue(card: Card): number {
  return card.rank;
}

/** All non-empty subsets of `table` indices whose values sum to `target`. */
export function captureOptions(table: readonly Card[], target: number): number[][] {
  const results: number[][] = [];
  const n = table.length;
  const walk = (start: number, sum: number, path: number[]) => {
    if (sum === target && path.length > 0) {
      results.push([...path]);
      return;
    }
    if (sum >= target) return;
    for (let i = start; i < n; i += 1) {
      path.push(i);
      walk(i + 1, sum + captureValue(table[i]), path);
      path.pop();
    }
  };
  walk(0, 0, []);
  return results;
}

export function legalMoves(state: ChkobbaState, seat = state.turn): ChkobbaMove[] {
  const hand = state.hands[seat];
  const moves: ChkobbaMove[] = [];
  hand.forEach((card, handIndex) => {
    const options = captureOptions(state.table, captureValue(card));
    if (options.length === 0) {
      moves.push({ handIndex, take: [] });
      return;
    }
    for (const take of options) {
      moves.push({ handIndex, take });
    }
  });
  return moves;
}

function dealToHands(deck: Card[], playerCount: PlayerCount, each: number): { deck: Card[]; hands: Card[][] } {
  const hands: Card[][] = Array.from({ length: playerCount }, () => []);
  const rest = [...deck];
  for (let round = 0; round < each; round += 1) {
    for (let seat = 0; seat < playerCount; seat += 1) {
      const card = rest.shift();
      if (card) hands[seat].push(card);
    }
  }
  return { deck: rest, hands };
}

export function createMatch(playerCount: PlayerCount, seed = Date.now(), matchTarget = MATCH_TARGET): ChkobbaState {
  return startRound(
    {
      playerCount,
      matchScore: [0, 0],
      matchTarget,
      deck: [],
      table: [],
      hands: Array.from({ length: playerCount }, () => []),
      captures: Array.from({ length: playerCount }, () => []),
      chkobbas: [0, 0],
      turn: 0,
      lastCaptureSeat: -1,
      phase: "playing",
      round: 0,
      lastBreakdown: null,
      winner: null,
      seed,
    },
    seed,
  );
}

export function startRound(state: ChkobbaState, seed = state.seed + state.round + 1): ChkobbaState {
  const random = mulberry32(seed);
  const deck = shuffleDeck(createDeck(), random);
  const table = deck.splice(0, 4);
  const dealt = dealToHands(deck, state.playerCount, 3);
  return {
    ...state,
    seed,
    deck: dealt.deck,
    table,
    hands: dealt.hands,
    captures: Array.from({ length: state.playerCount }, () => []),
    chkobbas: [0, 0],
    turn: state.round % state.playerCount,
    lastCaptureSeat: -1,
    phase: "playing",
    round: state.round + 1,
    lastBreakdown: null,
    winner: null,
  };
}

function allHandsEmpty(hands: readonly Card[][]): boolean {
  return hands.every((hand) => hand.length === 0);
}

function refillHands(state: ChkobbaState): ChkobbaState {
  if (state.deck.length === 0 || !allHandsEmpty(state.hands)) return state;
  const dealt = dealToHands(state.deck, state.playerCount, 3);
  return { ...state, deck: dealt.deck, hands: dealt.hands };
}

function teamCaptures(state: ChkobbaState, team: TeamIndex): Card[] {
  const cards: Card[] = [];
  for (let seat = 0; seat < state.playerCount; seat += 1) {
    if (teamOf(seat, state.playerCount) === team) cards.push(...state.captures[seat]);
  }
  return cards;
}

function premieraScore(cards: readonly Card[]): number {
  let total = 0;
  for (const suit of SUITS) {
    const best = cards.filter((card) => card.suit === suit).sort((a, b) => PREMIERA_WEIGHT[b.rank] - PREMIERA_WEIGHT[a.rank])[0];
    total += best ? PREMIERA_WEIGHT[best.rank] : 0;
  }
  return total;
}

export function scoreRound(state: ChkobbaState): RoundBreakdown {
  const piles: [Card[], Card[]] = [teamCaptures(state, 0), teamCaptures(state, 1)];
  const chkobbas = state.chkobbas;

  const cartes: TeamIndex | null =
    piles[0].length === piles[1].length ? null : piles[0].length > piles[1].length ? 0 : 1;

  const denariCount = (cards: Card[]) => cards.filter((card) => card.suit === "denari").length;
  const d0 = denariCount(piles[0]);
  const d1 = denariCount(piles[1]);
  const denari: TeamIndex | null = d0 === d1 ? null : d0 > d1 ? 0 : 1;

  const hasSettebello = (cards: Card[]) => cards.some((card) => card.suit === "denari" && card.rank === 7);
  const settebello: TeamIndex | null = hasSettebello(piles[0]) ? 0 : hasSettebello(piles[1]) ? 1 : null;

  const p0 = premieraScore(piles[0]);
  const p1 = premieraScore(piles[1]);
  const premiera: TeamIndex | null = p0 === p1 ? null : p0 > p1 ? 0 : 1;

  const points: [number, number] = [
    chkobbas[0] + (cartes === 0 ? 1 : 0) + (denari === 0 ? 1 : 0) + (settebello === 0 ? 1 : 0) + (premiera === 0 ? 1 : 0),
    chkobbas[1] + (cartes === 1 ? 1 : 0) + (denari === 1 ? 1 : 0) + (settebello === 1 ? 1 : 0) + (premiera === 1 ? 1 : 0),
  ];

  return { chkobbas, cartes, denari, settebello, premiera, points };
}

function finishRound(state: ChkobbaState): ChkobbaState {
  const next = { ...state, captures: state.captures.map((pile) => [...pile]), table: [...state.table] };
  if (next.table.length > 0 && next.lastCaptureSeat >= 0) {
    next.captures[next.lastCaptureSeat] = [...next.captures[next.lastCaptureSeat], ...next.table];
    next.table = [];
  }
  const breakdown = scoreRound(next);
  const matchScore: [number, number] = [
    next.matchScore[0] + breakdown.points[0],
    next.matchScore[1] + breakdown.points[1],
  ];
  const reached = matchScore[0] >= next.matchTarget || matchScore[1] >= next.matchTarget;
  const winner: TeamIndex | null = !reached
    ? null
    : matchScore[0] === matchScore[1]
      ? null
      : matchScore[0] > matchScore[1]
        ? 0
        : 1;

  return {
    ...next,
    matchScore,
    lastBreakdown: breakdown,
    phase: reached && winner !== null ? "matchEnd" : "roundEnd",
    winner: reached ? winner : null,
  };
}

export function applyMove(state: ChkobbaState, move: ChkobbaMove): ChkobbaState | null {
  if (state.phase !== "playing") return null;
  const seat = state.turn;
  const hand = state.hands[seat];
  if (move.handIndex < 0 || move.handIndex >= hand.length) return null;

  const card = hand[move.handIndex];
  const legal = legalMoves(state, seat).some(
    (option) =>
      option.handIndex === move.handIndex &&
      option.take.length === move.take.length &&
      option.take.every((index, i) => index === move.take[i]),
  );
  if (!legal) return null;

  const sortedTake = [...move.take].sort((a, b) => b - a);
  const table = [...state.table];
  const taken: Card[] = [];
  for (const index of sortedTake) {
    if (index < 0 || index >= table.length) return null;
    taken.push(table[index]);
    table.splice(index, 1);
  }

  const hands = state.hands.map((cards, i) => (i === seat ? cards.filter((_, idx) => idx !== move.handIndex) : [...cards]));
  const captures = state.captures.map((pile) => [...pile]);
  const chkobbas: [number, number] = [...state.chkobbas];
  let lastCaptureSeat = state.lastCaptureSeat;

  if (taken.length > 0) {
    captures[seat] = [...captures[seat], card, ...taken];
    lastCaptureSeat = seat;
    if (table.length === 0) {
      const team = teamOf(seat, state.playerCount);
      chkobbas[team] += 1;
    }
  } else {
    table.push(card);
  }

  let next: ChkobbaState = {
    ...state,
    hands,
    table,
    captures,
    chkobbas,
    lastCaptureSeat,
    turn: (seat + 1) % state.playerCount,
  };

  next = refillHands(next);

  if (allHandsEmpty(next.hands) && next.deck.length === 0) {
    return finishRound(next);
  }

  return next;
}

/** Continue after roundEnd (or rematch after matchEnd). */
export function continueMatch(state: ChkobbaState): ChkobbaState {
  if (state.phase === "matchEnd") {
    return createMatch(state.playerCount, state.seed + 97, state.matchTarget);
  }
  if (state.phase !== "roundEnd") return state;
  return startRound(state);
}

export function isMoveEqual(a: ChkobbaMove, b: ChkobbaMove): boolean {
  return (
    a.handIndex === b.handIndex &&
    a.take.length === b.take.length &&
    a.take.every((value, index) => value === b.take[index])
  );
}
