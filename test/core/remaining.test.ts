import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../../src/core/settings';
import { formatDuration, RemainingTime } from '../../src/core/timing/remaining';
import { tokenize } from '../../src/core/tokenizer/tokenize';

describe('RemainingTime', () => {
  const tokens = tokenize('a b c', 'markdown'); // "c" ends the paragraph: 2.5×
  const remaining = new RemainingTime(tokens, { ...defaultSettings, wpm: 600 });

  it('adds up the words after the current one, without ramp-up', () => {
    expect(remaining.after(0, 600)).toBe(100 + 250);
    expect(remaining.after(2, 600)).toBe(0);
  });

  it('rescales when the speed changes', () => {
    expect(remaining.after(0, 300)).toBe(700);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [59_400, '0:59'],
    [192_000, '3:12'],
    [3_723_000, '1:02:03'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
