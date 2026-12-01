export const SECRET_LENGTHS = [3, 4, 5] as const;
export type SecretLength = (typeof SECRET_LENGTHS)[number];
export const DEFAULT_SECRET_LENGTH: SecretLength = 4;

export const HINT_PENALTY = 2;

export interface GuessResult {
  bulls: number;
  cows: number;
}

export interface GuessEntry extends GuessResult {
  guess: string;
}

export type ValidationError = "digits" | "length" | "repeat";
export type GuessError = ValidationError | "duplicate";

export type ValidationResult =
  | { valid: true }
  | { valid: false; error: ValidationError };

const DIGITS = "0123456789";

export function isSecretLength(value: unknown): value is SecretLength {
  return SECRET_LENGTHS.includes(value as SecretLength);
}

/**
 * Picks `length` distinct digits (leading zero allowed) using a partial
 * Fisher–Yates shuffle. `random` must return a float in [0, 1).
 */
export function generateSecret(
  length: number = DEFAULT_SECRET_LENGTH,
  random: () => number = Math.random,
): string {
  if (!Number.isInteger(length) || length < 1 || length > DIGITS.length) {
    throw new RangeError(`Secret length must be an integer between 1 and ${DIGITS.length}`);
  }

  const pool = DIGITS.split("");
  for (let i = 0; i < length; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, length).join("");
}

export function validateGuess(guess: string, length: number): ValidationResult {
  if (!/^\d*$/.test(guess)) return { valid: false, error: "digits" };
  if (guess.length !== length) return { valid: false, error: "length" };
  if (new Set(guess).size !== guess.length) return { valid: false, error: "repeat" };
  return { valid: true };
}

/** Assumes both strings are valid and of equal length. */
export function evaluateGuess(secret: string, guess: string): GuessResult {
  let bulls = 0;
  let cows = 0;
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === secret[i]) bulls++;
    else if (secret.includes(guess[i])) cows++;
  }
  return { bulls, cows };
}

export function isWinningResult(result: GuessResult, length: number): boolean {
  return result.bulls === length;
}

/** At least one position always stays hidden, so hints can never solve the game. */
export function maxHints(length: number): number {
  return Math.max(0, length - 1);
}

/** Returns a random unrevealed position, or `null` when no more hints are allowed. */
export function pickHintPosition(
  length: number,
  revealed: readonly number[],
  random: () => number = Math.random,
): number | null {
  if (revealed.length >= maxHints(length)) return null;
  const hidden = Array.from({ length }, (_, i) => i).filter((i) => !revealed.includes(i));
  return hidden[Math.floor(random() * hidden.length)];
}

export function computeScore(attempts: number, hintsUsed: number): number {
  return attempts + hintsUsed * HINT_PENALTY;
}
