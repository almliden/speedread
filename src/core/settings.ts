import { defaultReadOptions, type ReadOptions } from './tokenizer/elementRules';

/**
 * Settings used by the core. A plain object: the core never reads VS Code
 * configuration itself (see src/vscode/config.ts for that).
 */
export interface Settings {
  /** Words per minute. */
  wpm: number;
  /** How much Faster / Slower changes `wpm`. */
  wpmStep: number;
  /** Words over which speed ramps up after starting or resuming. 0 = off. */
  rampUpWords: number;
  /** Speed at the start of a ramp-up, as a fraction of full speed. */
  rampUpStartFactor: number;
  /** Duration multiplier for the last word of a paragraph. */
  paragraphPause: number;
  /** Duration multiplier for the last word of a heading. */
  headingPause: number;
  /** Duration multiplier for the last word of a list item. */
  listItemPause: number;
  /** Duration multiplier for a word ending a sentence (. ! ?). */
  sentencePause: number;
  /** Duration multiplier for a word ending a clause (, ; : —). */
  clausePause: number;
  /** Extra time per letter beyond 6 letters, as a fraction (0.04 = +4% per letter). 0 = off. */
  wordLengthFactor: number;
  /** Words to step back when resuming after a pause. 0 = off. */
  rewindWords: number;
  /** Words longer than this are split into parts. */
  maxWordLength: number;
  /** Which optional Markdown elements to read. */
  read: ReadOptions;
  /** Extra abbreviations that don't end a sentence (added to the built-in ones). */
  abbreviations: string[];
  /** Words shown at once. 1 = one word at a time. */
  wordsPerFlash: number;
}

export const MIN_WPM = 60;
export const MAX_WPM = 1500;

export const defaultSettings: Settings = {
  wpm: 300,
  wpmStep: 25,
  rampUpWords: 10,
  rampUpStartFactor: 0.5,
  paragraphPause: 2.5,
  headingPause: 3,
  listItemPause: 1.8,
  sentencePause: 2,
  clausePause: 1.4,
  wordLengthFactor: 0.04,
  rewindWords: 3,
  maxWordLength: 14,
  read: defaultReadOptions,
  abbreviations: [],
  wordsPerFlash: 1,
};

export function clampWpm(wpm: number): number {
  return Math.min(MAX_WPM, Math.max(MIN_WPM, Math.round(wpm)));
}
