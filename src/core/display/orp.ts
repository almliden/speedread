/**
 * The Optimal Recognition Point (ORP) is the letter the eye should rest on.
 * It's slightly left of the word's centre. The reader keeps this letter in
 * the same screen position for every word, so the eye never has to move.
 */

/** Index of the ORP letter in a single word. Leading punctuation like quotes is skipped. */
export function orpIndex(word: string): number {
  const leading = word.match(/^[^\p{L}\p{N}]*/u)![0].length;
  const core = word.slice(leading).replace(/[^\p{L}\p{N}]+$/u, '');
  const length = core.length;

  let point: number;
  if (length <= 1) point = 0;
  else if (length <= 5) point = 1;
  else if (length <= 9) point = 2;
  else if (length <= 13) point = 3;
  else point = 4;

  return Math.min(leading + point, Math.max(0, word.length - 1));
}

/**
 * ORP for a group of words: about a third of the way in, like for a single
 * word, moved off a space onto the nearest letter.
 */
export function phraseOrpIndex(phrase: string): number {
  const target = Math.floor(phrase.length * 0.35);
  for (let distance = 0; distance < phrase.length; distance++) {
    for (const i of [target - distance, target + distance]) {
      if (i >= 0 && i < phrase.length && phrase[i] !== ' ') return i;
    }
  }
  return 0;
}

/**
 * Splits text into the part before the ORP letter, the letter, and the rest.
 * Text with spaces (a group of words) uses `phraseOrpIndex`.
 */
export function splitAtOrp(text: string): { before: string; orp: string; after: string } {
  const i = text.includes(' ') ? phraseOrpIndex(text) : orpIndex(text);
  return { before: text.slice(0, i), orp: text.charAt(i), after: text.slice(i + 1) };
}
