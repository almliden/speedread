import * as vscode from 'vscode';
import { formatDuration } from '../../core/timing/remaining';
import type { ReadingSession } from '../session';
import type { View } from './view';

/**
 * Status bar item. While reading: "▶ 350 wpm · 42%". Click to play/pause.
 * Otherwise it offers to start reading when a Markdown or plain-text file is open.
 */
export class StatusBar implements View {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  private readonly idleSubscription: vscode.Disposable;
  private session?: ReadingSession;

  constructor() {
    this.item.command = 'speedread.toggle';
    this.idleSubscription = vscode.window.onDidChangeActiveTextEditor(() => this.render());
    this.render();
  }

  bind(session: ReadingSession): vscode.Disposable {
    this.session = session;
    const subscription = session.onUpdate.on(() => this.render());
    this.render();
    return {
      dispose: () => {
        subscription.dispose();
        this.session = undefined;
        this.render();
      },
    };
  }

  dispose(): void {
    this.idleSubscription.dispose();
    this.item.dispose();
  }

  private render(): void {
    const session = this.session;
    if (session && session.state !== 'idle') {
      const icon = session.state === 'playing' ? '$(debug-pause)' : '$(play)';
      const percent = Math.round(session.progress * 100);
      const left = formatDuration(session.timeLeftMs);
      const scope = session.isSelection ? ' (selection)' : '';
      this.item.text = `${icon} ${session.wpm} wpm · ${percent}%${scope} · ${left} left`;
      this.item.tooltip =
        'SpeedRead: click to play/pause.\nFaster/slower: Ctrl+Alt+↑/↓ (⌘⌥↑/↓ on Mac).\n' +
        'Previous/next sentence: Ctrl+Alt+←/→ (⌃⌥←/→). Add Shift for paragraphs.';
      this.item.show();
      return;
    }

    const language = vscode.window.activeTextEditor?.document.languageId;
    if (language === 'markdown' || language === 'plaintext') {
      this.item.text = '$(play) SpeedRead';
      this.item.tooltip = 'Start speed reading from the cursor, or read the selection (Ctrl+Alt+R / ⌘⌥R)';
      this.item.show();
    } else {
      this.item.hide();
    }
  }
}
