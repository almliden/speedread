import { describe, expect, it } from 'vitest';
import { phraseOrpIndex, splitAtOrp } from '../../src/core/display/orp';
import { groupWords } from '../../src/core/player/grouping';
import { defaultSettings } from '../../src/core/settings';
import { wordDuration } from '../../src/core/timing/duration';
import { tokenize } from '../../src/core/tokenizer/tokenize';

const grouped = (source: string, size: number, maxLength?: number) =>
  groupWords(tokenize(source, 'markdown', { maxWordLength: 14 }), size, maxLength).map((t) => t.text);

describe('groupWords', () => {
  it('groups up to the given number of words', () => {
    expect(grouped('one two three four five six seven', 3)).toEqual(['one two three', 'four five six', 'seven']);
  });

  it('ends a group at punctuation and paragraph ends', () => {
    expect(grouped('one two, three four. five\n\nsix seven', 3)).toEqual([
      'one two,',
      'three four.',
      'five',
      'six seven',
    ]);
  });

  it('starts a new group at a heading', () => {
    expect(grouped('# Big title here\n\ntext', 2)).toEqual(['Big title', 'here', 'text']);
  });

  it('shows parts of a split long word on their own', () => {
    expect(grouped('an internationalization effort', 3)).toEqual(['an', 'internatio-', 'nalization', 'effort']);
  });

  it('keeps groups short enough to fit', () => {
    expect(grouped('aaaaaaaa bbbbbbbb cccccccc', 3, 20)).toEqual(['aaaaaaaa bbbbbbbb', 'cccccccc']);
  });

  it('covers the words in the document and keeps them as parts', () => {
    const source = 'one two three.';
    const [group] = groupWords(tokenize(source, 'markdown'), 3);
    expect(source.slice(group.start, group.end)).toBe('one two three.');
    expect(group.parts!.map((p) => p.text)).toEqual(['one', 'two', 'three.']);
    expect(group.endsSentence).toBe(true);
  });

  it('changes nothing for one word per flash', () => {
    expect(grouped('one two', 1)).toEqual(['one', 'two']);
  });
});

describe('timing of a group', () => {
  it('is the sum of its words, so words per minute stays accurate', () => {
    const tokens = tokenize('one extraordinary word.', 'markdown');
    const [group] = groupWords(tokens, 3);
    const settings = { ...defaultSettings, wpm: 600 };
    const sum = tokens.reduce((total, t) => total + wordDuration(t, 10, settings), 0);
    expect(wordDuration(group, 10, settings)).toBeCloseTo(sum);
  });
});

describe('phrase ORP', () => {
  it('sits about a third of the way in, on a letter', () => {
    expect(phraseOrpIndex('one two three')).toBe(4); // 13 × 0.35 = 4.55 → 4, the "t"
    expect(phraseOrpIndex('ab cd')).toBe(1);
    expect(splitAtOrp('to be').orp).not.toBe(' ');
  });
});
