import * as vscode from 'vscode';
import {
  isParagraphStart,
  isSentenceStart,
  nextStart,
  previousStart,
  stepIndex,
} from '../core/player/navigation';
import type { PlayerState } from '../core/player/player';
import { readSettings, saveWpm } from './config';
import { setContextKeys } from './context';
import { findNextFile } from './nextFile';
import type { PositionStore } from './positionStore';
import { ReadingSession, type JumpTarget, type OffsetRange } from './session';
import type { View } from './views/view';

/**
 * Owns the current reading session (at most one) and connects it to the views.
 * Commands call these methods; see commands.ts.
 */
export class SessionController implements vscode.Disposable {
  private session?: ReadingSession;
  private binding?: vscode.Disposable;
  private readonly subscriptions: vscode.Disposable[] = [];

  constructor(
    private readonly views: View[],
    private readonly positions: PositionStore,
  ) {
    this.subscriptions.push(
      vscode.workspace.onDidCloseTextDocument((doc) => {
        if (doc === this.session?.document) this.stop();
      }),
    );
  }

  // ── Starting and stopping ──────────────────────────────────────────

  /**
   * Play/pause. Starts a new session if nothing is running: from the
   * selection if there is one, otherwise from the cursor. With the cursor at
   * the top of a file read before, offers to continue where you left off.
   */
  async toggle(): Promise<void> {
    const session = this.session;
    if (session?.state === 'playing') return session.pause();
    if (session?.state === 'paused') return session.resume();

    // Nothing running, or finished: read the active file, or the same file again.
    const editor = vscode.window.activeTextEditor ?? editorFor(session?.document);
    if (!editor) return this.noEditor();

    const document = editor.document;
    const selection = editor.selection;
    if (!selection.isEmpty) {
      const range = { start: document.offsetAt(selection.start), end: document.offsetAt(selection.end) };
      return this.startSession(document, range.start, range);
    }

    let offset = document.offsetAt(selection.active);
    const saved = this.positions.get(document.uri);
    if (offset === 0 && saved && saved.offset > 0) {
      const percent = Math.round(saved.progress * 100);
      const choice = await vscode.window.showInformationMessage(
        `SpeedRead: continue where you left off (${percent}%)?`,
        'Continue',
        'From the top',
      );
      if (choice === 'Continue') offset = saved.offset;
    }
    this.startSession(document, offset);
  }

  /** Starts a new session at the cursor of the active editor, ignoring any selection. */
  startAtCursor(): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return this.noEditor();
    this.startSession(editor.document, editor.document.offsetAt(editor.selection.active));
  }

  /** Starts a new session where reading last stopped in the active file. */
  continueWhereLeftOff(): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return this.noEditor();
    const saved = this.positions.get(editor.document.uri);
    if (!saved) {
      vscode.window.showInformationMessage('SpeedRead: no saved position for this file yet.');
      return;
    }
    this.startSession(editor.document, saved.offset);
  }

  stop(): void {
    if (this.session) this.savePosition(this.session);
    this.binding?.dispose();
    this.session?.dispose();
    this.binding = undefined;
    this.session = undefined;
    setContextKeys(undefined);
  }

  // ── Speed ──────────────────────────────────────────────────────────

  faster(): void {
    this.changeSpeed(+1);
  }

  slower(): void {
    this.changeSpeed(-1);
  }

  // ── Navigation ─────────────────────────────────────────────────────

  stepBack(): void {
    this.jump((tokens, i) => stepIndex(tokens, i, -1));
  }
  stepForward(): void {
    this.jump((tokens, i) => stepIndex(tokens, i, +1));
  }
  previousSentence(): void {
    this.jump((tokens, i) => previousStart(tokens, i, isSentenceStart));
  }
  nextSentence(): void {
    this.jump((tokens, i) => nextStart(tokens, i, isSentenceStart));
  }
  previousParagraph(): void {
    this.jump((tokens, i) => previousStart(tokens, i, isParagraphStart));
  }
  nextParagraph(): void {
    this.jump((tokens, i) => nextStart(tokens, i, isParagraphStart));
  }

  dispose(): void {
    this.stop();
    this.subscriptions.forEach((s) => s.dispose());
  }

  // ── Internals ──────────────────────────────────────────────────────

  private startSession(document: vscode.TextDocument, offset: number, range?: OffsetRange): void {
    this.stop();
    const session = new ReadingSession(document, readSettings(), range);
    const viewBindings = this.views.map((view) => view.bind(session));

    let lastState: PlayerState | undefined;
    const stateSubscription = session.onUpdate.on(() => {
      setContextKeys(session.state);
      // Save the position when reading pauses or finishes, and at each
      // paragraph end, so it survives VS Code closing unexpectedly.
      const stateChanged = session.state !== lastState;
      lastState = session.state;
      if ((stateChanged && session.state !== 'playing') || session.current?.endsParagraph) {
        this.savePosition(session);
      }
      // Handle the end of the file after this update has reached every view.
      if (stateChanged && session.state === 'finished') {
        queueMicrotask(() => this.handleFinished(session));
      }
    });

    this.binding = vscode.Disposable.from(...viewBindings, stateSubscription);
    this.session = session;
    session.start(offset);
  }

  /**
   * What to do at the end of a file (`speedread.atEnd`):
   *  - stay:     keep the highlight and show "Done" (default)
   *  - stop:     stop reading and clear the highlight
   *  - nextFile: open the next file in the folder and keep reading
   */
  private async handleFinished(session: ReadingSession): Promise<void> {
    if (this.session !== session || session.state !== 'finished') return;
    const atEnd = vscode.workspace.getConfiguration('speedread').get<string>('atEnd', 'stay');
    if (atEnd === 'stop') {
      this.stop();
    } else if (atEnd === 'nextFile' && !session.isSelection) {
      await this.readNextFile(session);
    }
  }

  private async readNextFile(session: ReadingSession): Promise<void> {
    const current = session.document;
    let next: vscode.Uri | undefined;
    try {
      next = current.uri.scheme === 'untitled' ? undefined : await findNextFile(current.uri);
    } catch {
      next = undefined; // folder can't be read: behave like the last file
    }
    if (this.session !== session) return; // the user did something else meanwhile
    if (!next) {
      vscode.window.showInformationMessage('SpeedRead: that was the last file in this folder.');
      return;
    }
    const document = await vscode.workspace.openTextDocument(next);
    const column = editorFor(current)?.viewColumn;
    await vscode.window.showTextDocument(document, { viewColumn: column, preview: false, preserveFocus: true });
    if (this.session !== session) return;
    this.startSession(document, 0);
  }

  private savePosition(session: ReadingSession): void {
    // A selection is a one-off read; it doesn't move your place in the file.
    if (session.isSelection || session.isStale || session.state === 'idle') return;
    const uri = session.document.uri;
    if (session.state === 'finished') {
      this.positions.clear(uri);
    } else if (session.current) {
      this.positions.save(uri, { offset: session.current.start, progress: session.progress });
    }
  }

  private jump(target: JumpTarget): void {
    this.session?.jump(target);
  }

  private changeSpeed(direction: 1 | -1): void {
    if (!this.session) return;
    const step = readSettings().wpmStep;
    this.session.setWpm(this.session.wpm + direction * step);
    saveWpm(this.session.wpm);
  }

  private noEditor(): void {
    vscode.window.showInformationMessage('SpeedRead: open a file to start reading.');
  }
}

function editorFor(document: vscode.TextDocument | undefined): vscode.TextEditor | undefined {
  return document && vscode.window.visibleTextEditors.find((e) => e.document === document);
}
