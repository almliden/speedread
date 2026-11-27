import { describe, expect, it } from 'vitest';
import { defaultSettings, type Settings } from '../../src/core/settings';
import { wordDuration } from '../../src/core/timing/duration';
import { rampUpFactor } from '../../src/core/timing/rampUp';
import type { Token } from '../../src/core/token';

const settings: Settings = { ...defaultSettings, wpm: 600, rampUpWords: 4, rampUpStartFactor: 0.5 };
const word = (extra: Partial<Token> = {}): Token => ({
  text: 'word',
  start: 0,
  end: 4,
  endsClause: false,
  endsSentence: false,
  endsParagraph: false,
  block: 'paragraph',
  ...extra,
});

describe('wordDuration', () => {
  it('uses 60 000 / wpm once ramp-up is over', () => {
    expect(wordDuration(word(), 10, settings)).toBe(100);
  });

  it('pauses longer at the end of a paragraph', () => {
    expect(wordDuration(word({ endsParagraph: true }), 10, settings)).toBe(250);
  });

  it('is slower during ramp-up', () => {
    expect(wordDuration(word(), 0, settings)).toBe(200); // half speed
  });
});

describe('rampUpFactor', () => {
  it('rises linearly from the start factor to 1', () => {
    expect([0, 1, 2, 3, 4].map((n) => rampUpFactor(n, settings))).toEqual([0.5, 0.625, 0.75, 0.875, 1]);
  });

  it('is always 1 when ramp-up is off', () => {
    expect(rampUpFactor(0, { ...settings, rampUpWords: 0 })).toBe(1);
  });
});

describe('punctuation and word-length rules', () => {
  const at600 = { ...defaultSettings, wpm: 600 };

  it('pauses after sentences and clauses', () => {
    expect(wordDuration(word({ text: 'end.', endsSentence: true }), 10, at600)).toBe(200);
    expect(wordDuration(word({ text: 'so,', endsClause: true }), 10, at600)).toBeCloseTo(140);
  });

  it('does not stack the sentence pause on a paragraph pause', () => {
    expect(wordDuration(word({ endsSentence: true, endsParagraph: true }), 10, at600)).toBe(250);
  });

  it('shows long words longer, up to twice as long', () => {
    expect(wordDuration(word({ text: 'extraordinary' }), 10, at600)).toBeCloseTo(128); // 7 letters over → +28%
    expect(wordDuration(word({ text: 'extraordinary' }), 10, { ...at600, wordLengthFactor: 0.5 })).toBe(200);
    expect(wordDuration(word({ text: '"short,"' }), 10, { ...at600, clausePause: 1 })).toBe(100); // punctuation isn't counted
  });
});

describe('block pauses', () => {
  const at600 = { ...defaultSettings, wpm: 600 };

  it('pauses longest after headings and shorter after list items', () => {
    expect(wordDuration(word({ endsParagraph: true, block: 'heading' }), 10, at600)).toBe(300);
    expect(wordDuration(word({ endsParagraph: true, block: 'listItem' }), 10, at600)).toBe(180);
    expect(wordDuration(word({ endsParagraph: true, block: 'paragraph' }), 10, at600)).toBe(250);
  });

  it('only pauses at the end of the block', () => {
    expect(wordDuration(word({ block: 'heading' }), 10, at600)).toBe(100);
  });
});
