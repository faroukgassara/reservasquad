/** A question, then its four answers: the right one comes first, the game mixes them. */
export type OralText = readonly [string, string, string, string, string];

export interface OralQuestion {
  /** Never reuse one: the last games of each student remember the ids they have seen. */
  id: string;
  /** 1 (everybody knows) to 12. */
  level: number;
  fr: OralText;
  en: OralText;
  ar: OralText;
}
