import { describe, expect, it } from '@jest/globals';
import { ORAL } from '../oral.rules';
import { QUESTIONS } from '.';

const LANGUAGES = ['fr', 'en', 'ar'] as const;
const levels = Array.from({ length: ORAL.levels }, (_, i) => i + 1);

describe('questions of the grand oral', () => {
  it('has an id for each question, used once', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  });

  it('has enough questions at every level, so students do not meet the same ones each time', () => {
    const count = levels.map((level) => QUESTIONS.filter((q) => q.level === level).length);
    expect(Math.min(...count)).toBeGreaterThanOrEqual(20);
    expect(count.reduce((sum, n) => sum + n, 0)).toBe(QUESTIONS.length);
  });

  it('has a question and four different answers in each language', () => {
    const broken = QUESTIONS.filter((q) =>
      LANGUAGES.some((language) => {
        const [question, ...answers] = q[language];
        return !question.trim() || answers.length !== 4 || new Set(answers.map((a) => a.trim().toLowerCase())).size !== 4;
      }),
    );
    expect(broken.map((q) => q.id)).toEqual([]);
  });

  it('is written in Arabic letters and Latin digits in Arabic', () => {
    const wrong = QUESTIONS.filter((q) => !/[\u0600-\u06ff].*؟$/.test(q.ar[0]) || /[\u0660-\u0669]/.test(q.ar.join()));
    expect(wrong.map((q) => q.id)).toEqual([]);
  });

  it('fits on a small phone', () => {
    const long = QUESTIONS.filter((q) =>
      LANGUAGES.some((language) => q[language][0].length > 110 || q[language].slice(1).some((a) => a.length > 30)),
    );
    expect(long.map((q) => q.id)).toEqual([]);
  });

  it('never asks the same thing twice', () => {
    const key = (question: string) => question.toLowerCase().replace(/\s+/g, ' ');
    for (const language of LANGUAGES) {
      const asked = QUESTIONS.map((q) => key(q[language][0]));
      expect(asked.filter((question, i) => asked.indexOf(question) !== i)).toEqual([]);
    }
  });
});
