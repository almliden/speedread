import { describe, expect, it } from 'vitest';
import { mergeSettings } from '../../src/browser/settings';
import { defaultSettings } from '../../src/core/settings';

describe('mergeSettings', () => {
  it('uses defaults for missing, wrongly typed and out-of-range values', () => {
    const { reading, display } = mergeSettings({
      wpm: 5000,
      wordsPerFlash: 9,
      sentencePause: 'slow',
      'read.codeBlocks': true,
      abbreviations: ['ca.', 3],
      theme: 'purple',
      fontSize: 4,
    });
    expect(reading.wpm).toBe(1500);
    expect(reading.wordsPerFlash).toBe(5);
    expect(reading.sentencePause).toBe(defaultSettings.sentencePause);
    expect(reading.read).toEqual({ ...defaultSettings.read, codeBlocks: true });
    expect(reading.abbreviations).toEqual(['ca.']);
    expect(display.theme).toBe('auto');
    expect(display.fontSize).toBe(16);
  });

  it('returns the defaults when nothing is stored', () => {
    expect(mergeSettings(undefined).reading).toEqual(defaultSettings);
  });
});
