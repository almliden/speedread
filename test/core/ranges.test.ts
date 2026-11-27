import { describe, expect, it } from 'vitest';
import { mergeRanges } from '../../src/core/display/ranges';

describe('mergeRanges', () => {
  it('sorts and merges overlapping ranges', () => {
    expect(mergeRanges([{ start: 10, end: 20 }, { start: 0, end: 5 }, { start: 15, end: 25 }])).toEqual([
      { start: 0, end: 5 },
      { start: 10, end: 25 },
    ]);
  });

  it('merges across gaps the caller allows', () => {
    const text = 'one two\n\nthree';
    const isSpace = (s: number, e: number) => /^\s*$/.test(text.slice(s, e));
    expect(mergeRanges([{ start: 0, end: 3 }, { start: 4, end: 7 }, { start: 9, end: 14 }], isSpace)).toEqual([
      { start: 0, end: 14 },
    ]);
  });
});
