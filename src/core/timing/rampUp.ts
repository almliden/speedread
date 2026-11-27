import type { Settings } from '../settings';

/**
 * Speed factor during ramp-up, from `rampUpStartFactor` up to 1.
 * `wordsPlayed` counts words shown since playback last started or resumed
 * (0 for the first word).
 */
export function rampUpFactor(wordsPlayed: number, settings: Settings): number {
  const { rampUpWords, rampUpStartFactor } = settings;
  if (rampUpWords <= 0 || wordsPlayed >= rampUpWords) return 1;
  const progress = wordsPlayed / rampUpWords;
  return rampUpStartFactor + (1 - rampUpStartFactor) * progress;
}
