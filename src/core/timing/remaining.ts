import type { Settings } from '../settings';
import type { Token } from '../token';
import { wordDuration } from './duration';

/**
 * Time left to read, from a given word to the end, at full speed.
 *
 * Durations are added up once per token list. Every duration is proportional
 * to 1/wpm, so a speed change only rescales the total instead of re-adding.
 */
export class RemainingTime {
  /** `suffix[i]` = total ms for tokens i…end at `referenceWpm`. */
  private readonly suffix: Float64Array;
  private readonly referenceWpm: number;

  constructor(tokens: readonly Token[], settings: Settings) {
    this.referenceWpm = settings.wpm;
    this.suffix = new Float64Array(tokens.length + 1);
    for (let i = tokens.length - 1; i >= 0; i--) {
      // Infinity words played: ramp-up is over.
      this.suffix[i] = this.suffix[i + 1] + wordDuration(tokens[i], Infinity, settings);
    }
  }

  /** Milliseconds to read the words after `index`, at `wpm`. */
  after(index: number, wpm: number): number {
    const i = Math.min(Math.max(index + 1, 0), this.suffix.length - 1);
    return (this.suffix[i] * this.referenceWpm) / wpm;
  }
}

/** Formats milliseconds as "m:ss", or "h:mm:ss" for an hour or more. */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
