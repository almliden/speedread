import type { Token } from '../token';
import { realClock, type Clock } from './clock';
import { Emitter } from './events';

/**
 *  idle ──start──▶ playing ──pause──▶ paused ──resume──▶ playing
 *                    │                                     │
 *                    └──────────── last word ──────────────┴──▶ finished
 *  any state ──stop──▶ idle
 */
export type PlayerState = 'idle' | 'playing' | 'paused' | 'finished';

/** How long to show a token. `wordsPlayed` counts words since the last start/resume. */
export type DurationFn = (token: Token, wordsPlayed: number) => number;

/**
 * Steps through tokens one at a time. Knows nothing about VS Code:
 * it only keeps the current index and state, and emits events.
 */
export class Player {
  /** A new word is current. Value: its index. */
  readonly onWord = new Emitter<number>();
  readonly onStateChange = new Emitter<PlayerState>();

  private _state: PlayerState = 'idle';
  private _index = 0;
  private wordsPlayed = 0;
  private timer: unknown;

  constructor(
    private _tokens: Token[],
    private readonly durationOf: DurationFn,
    private readonly clock: Clock = realClock,
  ) {}

  get state(): PlayerState {
    return this._state;
  }
  get index(): number {
    return this._index;
  }
  get tokens(): readonly Token[] {
    return this._tokens;
  }
  get current(): Token | undefined {
    return this._tokens[this._index];
  }

  /** Starts playing from `index`. */
  start(index = 0): void {
    this.clearTimer();
    if (this._tokens.length === 0) {
      this.setState('finished');
      return;
    }
    this._index = this.clamp(index);
    this.play();
  }

  pause(): void {
    if (this._state !== 'playing') return;
    this.clearTimer();
    this.setState('paused');
  }

  resume(): void {
    if (this._state === 'paused') this.play();
  }

  stop(): void {
    this.clearTimer();
    this.setState('idle');
  }

  /** Jumps to a word. Keeps playing if playing; after finishing, becomes paused there. */
  seek(index: number): void {
    this._index = this.clamp(index);
    if (this._state === 'playing') {
      this.clearTimer();
      this.play();
      return;
    }
    if (this._state === 'finished') this.setState('paused');
    this.onWord.emit(this._index);
  }

  /** Replaces the tokens (e.g. after the document was edited) and moves to `index`. */
  load(tokens: Token[], index: number): void {
    this._tokens = tokens;
    this._index = this.clamp(index);
    if (this._state === 'playing') {
      this.clearTimer();
      this.play();
    }
  }

  dispose(): void {
    this.clearTimer();
    this.onWord.clear();
    this.onStateChange.clear();
  }

  private play(): void {
    this.wordsPlayed = 0;
    this.setState('playing');
    this.showCurrent();
  }

  private showCurrent(): void {
    this.onWord.emit(this._index);
    const token = this._tokens[this._index];
    this.timer = this.clock.setTimeout(() => this.advance(), this.durationOf(token, this.wordsPlayed));
  }

  private advance(): void {
    this.timer = undefined;
    this.wordsPlayed++;
    if (this._index + 1 >= this._tokens.length) {
      this.setState('finished');
      return;
    }
    this._index++;
    this.showCurrent();
  }

  private setState(state: PlayerState): void {
    if (this._state === state) return;
    this._state = state;
    this.onStateChange.emit(state);
  }

  private clearTimer(): void {
    if (this.timer !== undefined) this.clock.clearTimeout(this.timer);
    this.timer = undefined;
  }

  private clamp(index: number): number {
    return Math.max(0, Math.min(index, this._tokens.length - 1));
  }
}
