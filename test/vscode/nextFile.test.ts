import { describe, expect, it } from 'vitest';
import { nextName } from '../../src/vscode/nextFile';

describe('nextName', () => {
  const names = ['10-usage.md', '2-intro.md', '3-Setup.md', 'notes.txt', 'README.MD'];

  it('picks the next file with the same extension, in natural order', () => {
    expect(nextName(names, '2-intro.md')).toBe('3-Setup.md');
    expect(nextName(names, '3-Setup.md')).toBe('10-usage.md');
    expect(nextName(names, '10-usage.md')).toBe('README.MD');
  });

  it('returns nothing after the last file', () => {
    expect(nextName(names, 'README.MD')).toBeUndefined();
    expect(nextName(names, 'notes.txt')).toBeUndefined();
  });
});
