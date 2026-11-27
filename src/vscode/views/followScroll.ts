import * as vscode from 'vscode';
import type { ReadingSession } from '../session';
import type { View } from './view';

/**
 * Scrolls the editor so the current word stays visible. Only scrolls when the
 * word goes off-screen, and never moves the cursor.
 * Turned on and off with the `speedread.followScroll` setting.
 */
export class FollowScroll implements View {
  bind(session: ReadingSession): vscode.Disposable {
    if (!vscode.workspace.getConfiguration('speedread').get('followScroll', true)) {
      return { dispose() {} };
    }
    return session.onUpdate.on(() => this.reveal(session));
  }

  dispose(): void {}

  private reveal(session: ReadingSession): void {
    const token = session.current;
    if (!token || session.isStale || session.state === 'idle') return;

    const range = new vscode.Range(
      session.document.positionAt(token.start),
      session.document.positionAt(token.end),
    );
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document !== session.document) continue;
      if (editor.visibleRanges.some((visible) => visible.contains(range))) continue;
      editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
  }
}
