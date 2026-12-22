import { BASE } from './base';
import { CULTURE } from './culture';
import { SCIENCES } from './sciences';
import { TERRE } from './terre';
import { VIE } from './vie';
import type { OralQuestion } from './types';

export type { OralQuestion, OralText } from './types';

/** Every question of the grand oral. The right answers never leave the server before the student answers. */
export const QUESTIONS: OralQuestion[] = [...BASE, ...TERRE, ...SCIENCES, ...CULTURE, ...VIE];
