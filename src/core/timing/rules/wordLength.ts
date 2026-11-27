import type { TimingRule } from '../duration';

/** Words up to this many letters get normal time. */
const NORMAL_LENGTH = 6;
/** Never show a word more than this many times longer because of its length. */
const MAX_MULTIPLIER = 2;

/** Long words take longer to recognise, so show them a bit longer. */
export const wordLength: TimingRule = (token, settings) => {
  const letters = token.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  const extra = Math.max(0, letters - NORMAL_LENGTH) * settings.wordLengthFactor;
  return Math.min(MAX_MULTIPLIER, 1 + extra);
};
