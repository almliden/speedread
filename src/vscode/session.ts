import * as vscode from 'vscode';
import { mergeRanges, type OffsetRange } from '../core/display/ranges';
import { groupWords } from '../core/player/grouping';
import { Emitter } from '../core/player/events';
import { rewindIndex } from '../core/player/navigation';
import { Player, type PlayerState } from '../core/player/player';
import { clampWpm, type Settings } from '../core/settings';
import { wordDuration } from '../core/timing/duration';
import { RemainingTime } from '../core/timing/remaining';
import type { Token } from '../core/token';
import { sliceTokens, tokenize, tokenIndexAt } from '../core/tokenizer/tokenize';

export type { OffsetRange };

/** Picks a word to move to, given the tokens and the current index. */
export type JumpTarget = (tokens: readonly Token[], index: number) => number;

/**
 * One reading session: one document (or a selected part of it), one Player.
 *
 * Views don't talk to the Player. They listen to `onUpdate` and read the
 * session's current state (`current`, `state`, `wpm`, …) to render.
 */
export class ReadingSession implements vscode.Disposable {
  /** Fires whenever anything views show has changed: word, state or speed. */
  readonly onUpdate = new Emitter<void>();

  private readonly player: Player;
  private remaining: RemainingTime;
  private readonly subscriptions: vscode.Disposable[] = [];

  /**
   * Read text is a list of stretches. `readBefore` holds finished stretches
   * (as offsets); the current stretch runs from `anchorIndex` to the current word.
   * A new stretch starts whenever reading moves somewhere else.
   */
  private readBefore: OffsetRange[] = [];
  private anchorIndex = 0;
  /** Where the user moved the cursor while paused, if they did. */
  private movedCursorOffset?: number;
  /** Skip the rewind on the next resume (the user just picked a word to go to). */
  private skipRewind = false;
  /** Set when the document was edited; tokens are rebuilt on the next resume. */
  private pendingEdit?: { currentOffset: number; anchorOffset: number };

  /**
   * @param range Read only this part of the document (a selection). Words
   *              partly inside it are included.
   */
  constructor(
    readonly document: vscode.TextDocument,
    private readonly settings: Settings,
    private range?: OffsetRange,
  ) {
    const tokens = this.tokenizeDocument();
    this.remaining = new RemainingTime(tokens, settings);
    this.player = new Player(tokens, (token, wordsPlayed) =>
      wordDuration(token, wordsPlayed, this.settings),
    );
    this.player.onWord.on(() => this.onUpdate.emit());
    this.player.onStateChange.on(() => this.onUpdate.emit());

    this.subscriptions.push(
      vscode.workspace.onDidChangeTextDocument((e) => this.handleEdit(e)),
      vscode.window.onDidChangeTextEditorSelection((e) => this.handleCursorMove(e)),
    );
  }

  // ── State read by views ────────────────────────────────────────────

  get state(): PlayerState {
    return this.player.state;
  }
  get tokens(): readonly Token[] {
    return this.player.tokens;
  }
  get index(): number {
    return this.player.index;
  }
  get current(): Token | undefined {
    return this.player.current;
  }
  get wpm(): number {
    return this.settings.wpm;
  }
  /** All text read so far in this session, merged, as document offsets. */
  get readRanges(): OffsetRange[] {
    const ranges = [...this.readBefore];
    const first = this.player.tokens[this.anchorIndex];
    const current = this.player.current;
    if (first && current && first.start <= current.start) {
      ranges.push({ start: first.start, end: current.end });
    }
    const text = this.document.getText();
    return mergeRanges(ranges, (start, end) => /^\s*$/.test(text.slice(start, end)));
  }
  /** True when reading only a selection. */
  get isSelection(): boolean {
    return this.range !== undefined;
  }
  /** 0–1, how far through the document (or selection) the current word is. */
  get progress(): number {
    const count = this.player.tokens.length;
    return count === 0 ? 1 : (this.player.index + 1) / count;
  }
  /** Milliseconds left to read after the current word, at the current speed. */
  get timeLeftMs(): number {
    return this.remaining.after(this.player.index, this.settings.wpm);
  }
  /** True after an edit, until tokens are rebuilt. Token offsets may be out of date. */
  get isStale(): boolean {
    return this.pendingEdit !== undefined;
  }

  // ── Controls ───────────────────────────────────────────────────────

  /** Starts reading at the word at (or after) `offset`. */
  start(offset: number): void {
    this.anchorIndex = tokenIndexAt(this.player.tokens, offset);
    this.player.start(this.anchorIndex);
  }

  pause(): void {
    this.movedCursorOffset = undefined;
    this.skipRewind = false;
    this.player.pause();
  }

  /**
   * Resumes. If the cursor was moved while paused, continues from there.
   * After a jump, continues from the word jumped to. Otherwise steps back a
   * few words (`rewindWords`) to pick up the context.
   */
  resume(): void {
    this.applyPendingEdit();
    if (this.movedCursorOffset !== undefined) {
      this.moveTo(tokenIndexAt(this.player.tokens, this.movedCursorOffset));
    } else if (!this.skipRewind) {
      this.moveTo(rewindIndex(this.player.tokens, this.player.index, this.settings.rewindWords));
    }
    this.movedCursorOffset = undefined;
    this.skipRewind = false;
    this.player.resume();
  }

  /** Moves to another word (step or jump navigation). Keeps playing if playing. */
  jump(target: JumpTarget): void {
    this.applyPendingEdit();
    this.moveTo(target(this.player.tokens, this.player.index));
    this.movedCursorOffset = undefined;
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
    this.subscriptions.forEach((s) => s.dispose());
  }

  /** Seeks to a word, keeping what was read so far marked as read. */
  private moveTo(index: number): void {
    this.readBefore = this.readRanges;
    this.anchorIndex = index;
    this.player.seek(index);
  }

  // ── Editor events ──────────────────────────────────────────────────

  private handleCursorMove(e: vscode.TextEditorSelectionChangeEvent): void {
    if (e.textEditor.document !== this.document || this.state !== 'paused') return;
    this.movedCursorOffset = this.document.offsetAt(e.selections[0].active);
  }

  /**
   * The document changed. Pause, and remember where we were in terms of
   * document offsets (shifted by the edit). Tokens are rebuilt on resume,
   * so typing several characters doesn't re-parse the file each time.
   */
  private handleEdit(e: vscode.TextDocumentChangeEvent): void {
    if (e.document !== this.document || e.contentChanges.length === 0) return;
    if (this.state === 'playing') this.player.pause();

    const pending = this.pendingEdit ?? {
      currentOffset: this.player.current?.start ?? 0,
      anchorOffset: this.player.tokens[this.anchorIndex]?.start ?? 0,
    };
    for (const change of e.contentChanges) {
      pending.currentOffset = shiftOffset(pending.currentOffset, change);
      pending.anchorOffset = shiftOffset(pending.anchorOffset, change);
      this.readBefore = this.readBefore.map((r) => ({
        start: shiftOffset(r.start, change),
        end: shiftOffset(r.end, change),
      }));
      if (this.range) {
        this.range = {
          start: shiftOffset(this.range.start, change),
          end: shiftOffset(this.range.end, change),
        };
      }
    }
    this.pendingEdit = pending;
    this.onUpdate.emit();
  }

  private applyPendingEdit(): void {
    if (!this.pendingEdit) return;
    const tokens = this.tokenizeDocument();
    const { currentOffset, anchorOffset } = this.pendingEdit;
    this.pendingEdit = undefined;
    this.anchorIndex = tokenIndexAt(tokens, anchorOffset);
    this.remaining = new RemainingTime(tokens, this.settings);
    this.player.load(tokens, tokenIndexAt(tokens, currentOffset));
  }

  private tokenizeDocument(): Token[] {
    const all = tokenize(this.document.getText(), this.document.languageId, {
      maxWordLength: this.settings.maxWordLength,
      read: this.settings.read,
      abbreviations: this.settings.abbreviations,
    });
    const tokens = this.range ? sliceTokens(all, this.range.start, this.range.end) : all;
    return groupWords(tokens, this.settings.wordsPerFlash);
  }
}

/** Where `offset` ends up after a text change. */
function shiftOffset(offset: number, change: vscode.TextDocumentContentChangeEvent): number {
  const changeEnd = change.rangeOffset + change.rangeLength;
  if (changeEnd <= offset) return offset + change.text.length - change.rangeLength;
  if (change.rangeOffset < offset) return change.rangeOffset; // the word itself was edited
  return offset;
}
