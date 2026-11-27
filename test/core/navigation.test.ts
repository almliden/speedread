import { describe, expect, it } from 'vitest';
import {
  isParagraphStart,
  isSentenceStart,
  nextStart,
  previousStart,
  rewindIndex,
  stepIndex,
} from '../../src/core/player/navigation';
import { tokenize } from '../../src/core/tokenizer/tokenize';

describe('rewindIndex', () => {
  const tokens = tokenize('one two.\n\nthree four five six', 'markdown'); // indexes 0–5

  it('steps back the given number of words', () => {
    expect(rewindIndex(tokens, 5, 2)).toBe(3);
  });
  it('stops at the start of the paragraph', () => {
    expect(rewindIndex(tokens, 3, 3)).toBe(2);
    expect(rewindIndex(tokens, 2, 3)).toBe(2);
  });
  it('does nothing when rewind is off', () => {
    expect(rewindIndex(tokens, 5, 0)).toBe(5);
  });
});

describe('sentence and paragraph jumps', () => {
  const tokens = tokenize('One two. Three four.\n\nFive six.', 'markdown');
  //                       0   1    2     3            4    5

  it('finds the next start', () => {
    expect(nextStart(tokens, 0, isSentenceStart)).toBe(2);
    expect(nextStart(tokens, 2, isSentenceStart)).toBe(4);
    expect(nextStart(tokens, 0, isParagraphStart)).toBe(4);
    expect(nextStart(tokens, 4, isParagraphStart)).toBe(4); // no next: stay
  });

  it('goes to the start of the current one, or the previous one when already there', () => {
    expect(previousStart(tokens, 3, isSentenceStart)).toBe(2);
    expect(previousStart(tokens, 2, isSentenceStart)).toBe(0);
    expect(previousStart(tokens, 5, isParagraphStart)).toBe(4);
    expect(previousStart(tokens, 4, isParagraphStart)).toBe(0);
    expect(previousStart(tokens, 0, isParagraphStart)).toBe(0);
  });

  it('steps one word, staying inside the list', () => {
    expect(stepIndex(tokens, 0, -1)).toBe(0);
    expect(stepIndex(tokens, 5, +1)).toBe(5);
    expect(stepIndex(tokens, 2, +1)).toBe(3);
  });
});
