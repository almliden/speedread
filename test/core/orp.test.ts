import { describe, expect, it } from 'vitest';
import { orpIndex, splitAtOrp } from '../../src/core/display/orp';

describe('orpIndex', () => {
  it.each([
    ['a', 0],
    ['the', 1],
    ['reading', 2],
    ['extensions', 3],
    ['internationalization', 4],
  ])('%s → %i', (word, expected) => {
    expect(orpIndex(word)).toBe(expected);
  });

  it('skips leading punctuation', () => {
    expect(orpIndex('"Hello,"')).toBe(2); // the "e"
  });
});

describe('splitAtOrp', () => {
  it('splits around the ORP letter', () => {
    expect(splitAtOrp('reading')).toEqual({ before: 're', orp: 'a', after: 'ding' });
  });
});
