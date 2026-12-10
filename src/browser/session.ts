import { groupWords } from '../core/player/grouping';
import { Emitter } from '../core/player/events';
import { rewindIndex } from '../core/player/navigation';
import { Player, type PlayerState } from '../core/player/player';
import { clampWpm, type Settings } from '../core/settings';
import { wordDuration } from '../core/timing/duration';
import { RemainingTime } from '../core/timing/remaining';
import type { Token } from '../core/token';
import { tokenize, tokenIndexAt } from '../core/tokenizer/tokenize';

/** Picks a word to move to, given the tokens and the current index. */
export type JumpTarget = (tokens: readonly Token[], index: number) => number;

/** Tokens `from`–`to` (inclusive) that have been read. */
export interface TokenStretch {
  from: number;
  to: number;
}

/**
 * One reading session in the browser: the Markdown extracted from a page (or
 * a selection) and one Player. The browser counterpart of src/vscode/session.ts,
 * without editor concerns (cursor, edits, highlighting).
 */
export class BrowserSession {
  /** Fires whenever anything the reader shows has changed: word, state or speed. */
  readonly onUpdate = new Emitter<void>();

  private readonly player: Player;
  private readonly remaining: RemainingTime;
  /** Skip the rewind on the next resume (the user just picked a word to go to). */
  private skipRewind = false;
  /**
   * Read text is a list of stretches: `readBefore` holds finished ones, the
   * current one runs from `anchorIndex` to the current word. A new stretch
   * starts whenever reading moves somewhere else (like src/vscode/session.ts).
   */
  private readBefore: TokenStretch[] = [];
  private anchorIndex = 0;

  constructor(
    markdown: string,
    private readonly settings: Settings,
    /** True when reading only a selection. */
    readonly isSelection: boolean,
  ) {
    const tokens = groupWords(
      tokenize(markdown, 'markdown', {
        maxWordLength: settings.maxWordLength,
        read: settings.read,
        abbreviations: settings.abbreviations,
      }),
      settings.wordsPerFlash,
    );
    this.remaining = new RemainingTime(tokens, settings);
    this.player = new Player(tokens, (token, wordsPlayed) => wordDuration(token, wordsPlayed, this.settings));
    this.player.onWord.on(() => this.onUpdate.emit());
    this.player.onStateChange.on(() => this.onUpdate.emit());
  }

  get state(): PlayerState {
    return this.player.state;
  }
  get tokens(): readonly Token[] {
    return this.player.tokens;
  }
  get current(): Token | undefined {
    return this.player.current;
  }
  get index(): number {
    return this.player.index;
  }
  /** Everything read so far, as merged, sorted stretches of token indices. */
  get readStretches(): TokenStretch[] {
    const stretches = [...this.readBefore];
    if (this.player.state !== 'idle' && this.anchorIndex <= this.player.index) {
      stretches.push({ from: this.anchorIndex, to: this.player.index });
    }
    stretches.sort((a, b) => a.from - b.from);
    const merged: TokenStretch[] = [];
    for (const s of stretches) {
      const last = merged[merged.length - 1];
      if (last && s.from <= last.to + 1) last.to = Math.max(last.to, s.to);
      else merged.push({ ...s });
    }
    return merged;
  }
  get wpm(): number {
    return this.settings.wpm;
  }
  /** 0–1, how far through the text the current word is. */
  get progress(): number {
    const count = this.player.tokens.length;
    return count === 0 ? 1 : (this.player.index + 1) / count;
  }
  /** Milliseconds left to read after the current word, at the current speed. */
  get timeLeftMs(): number {
    return this.remaining.after(this.player.index, this.settings.wpm);
  }

  /** Starts reading at the word at (or after) `offset` in the text. */
  start(offset = 0): void {
    this.skipRewind = false;
    this.readBefore = this.readStretches;
    this.anchorIndex = tokenIndexAt(this.player.tokens, offset);
    this.player.start(this.anchorIndex);
  }

  pause(): void {
    this.skipRewind = false;
    this.player.pause();
  }

  /** Resumes, stepping back a few words (`rewindWords`) unless the user just jumped. */
  resume(): void {
    if (!this.skipRewind) {
      this.moveTo(rewindIndex(this.player.tokens, this.player.index, this.settings.rewindWords));
    }
    this.skipRewind = false;
    this.player.resume();
  }

  /** Moves to another word. Keeps playing if playing. */
  jump(target: JumpTarget): void {
    this.moveTo(target(this.player.tokens, this.player.index));
    this.skipRewind = true;
  }

  stop(): void {
    this.player.stop();
  }

  setWpm(wpm: number): void {
    this.settings.wpm = clampWpm(wpm);
    this.onUpdate.emit();
  }

  dispose(): void {
    this.player.dispose();
    this.onUpdate.clear();
  }

  /** Seeks to a word, keeping what was read so far marked as read. */
  private moveTo(index: number): void {
    this.readBefore = this.readStretches;
    this.anchorIndex = this.player.tokens.length ? Math.max(0, Math.min(index, this.player.tokens.length - 1)) : 0;
    this.player.seek(index);
  }
}
