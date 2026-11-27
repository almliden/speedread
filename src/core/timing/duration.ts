import type { Settings } from '../settings';
import type { Token } from '../token';
import { rampUpFactor } from './rampUp';
import { timingRules } from './rules';

/**
 * A timing rule returns a multiplier for how long a word is shown:
 * 1 = normal, 2 = twice as long. Rules only look at the word itself;
 * anything that depends on playback (like ramp-up) is handled here.
 */
export type TimingRule = (token: Token, settings: Settings) => number;

/**
 * How long to show a word, in milliseconds.
 *
 *   duration = (60 000 / wpm) × (product of rule multipliers) ÷ ramp-up factor
 */
export function wordDuration(
  token: Token,
  wordsPlayed: number,
  settings: Settings,
  rules: TimingRule[] = timingRules,
): number {
  // A group of words takes as long as its words would one by one.
  if (token.parts) {
    return token.parts.reduce((sum, part) => sum + wordDuration(part, wordsPlayed, settings, rules), 0);
  }
  const base = 60_000 / settings.wpm;
  const multiplier = rules.reduce((product, rule) => product * rule(token, settings), 1);
  return (base * multiplier) / rampUpFactor(wordsPlayed, settings);
}
