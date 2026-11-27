import type { Token } from '../token';

/**
 * Finding words to move to. Pure functions over the token list; the session
 * calls them and then seeks the Player to the result.
 */

/** A test for "does a sentence/paragraph start at index i?" */
export type BoundaryTest = (tokens: readonly Token[], i: number) => boolean;

export const isParagraphStart: BoundaryTest = (tokens, i) =>
  i === 0 || tokens[i - 1].endsParagraph;

export const isSentenceStart: BoundaryTest = (tokens, i) =>
  i === 0 || tokens[i - 1].endsSentence || tokens[i - 1].endsParagraph;

/** One word forward (+1) or back (-1), staying inside the list. */
export function stepIndex(tokens: readonly Token[], index: number, delta: number): number {
  return Math.max(0, Math.min(tokens.length - 1, index + delta));
}

/**
 * Like "previous track" on a music player: goes to the start of the current
 * sentence/paragraph, or to the previous one if already at its start.
 */
export function previousStart(tokens: readonly Token[], index: number, isStart: BoundaryTest): number {
  for (let i = index - 1; i > 0; i--) {
    if (isStart(tokens, i)) return i;
  }
  return 0;
}

/** Start of the next sentence/paragraph. Stays put if there is none. */
export function nextStart(tokens: readonly Token[], index: number, isStart: BoundaryTest): number {
  for (let i = index + 1; i < tokens.length; i++) {
    if (isStart(tokens, i)) return i;
  }
  return index;
}

/**
 * Index to resume from after a pause: up to `words` words back, without
 * going back into the previous paragraph.
 */
export function rewindIndex(tokens: readonly Token[], index: number, words: number): number {
  let i = index;
  for (let n = 0; n < words && i > 0; n++) {
    if (isParagraphStart(tokens, i)) break;
    i--;
  }
  return i;
}
