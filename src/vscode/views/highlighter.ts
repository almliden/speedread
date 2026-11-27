import * as vscode from 'vscode';
import type { ReadingSession } from '../session';
import type { View } from './view';

/** Puts a background on the text that has been read so far. */
export class Highlighter implements View {
  private readonly decoration = vscode.window.createTextEditorDecorationType({
    backgroundColor: new vscode.ThemeColor('speedread.readBackground'),
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });

  bind(session: ReadingSession): vscode.Disposable {
    const render = () => this.render(session);
    const subscriptions = [
      session.onUpdate.on(render),
      // Re-apply when the document is shown in another editor or split.
      vscode.window.onDidChangeVisibleTextEditors(render),
    ];
    render();
    return {
      dispose: () => {
        subscriptions.forEach((s) => s.dispose());
        this.clear(session.document);
      },
    };
  }

  dispose(): void {
    this.decoration.dispose();
  }

  private render(session: ReadingSession): void {
    // After an edit, VS Code moves existing decorations along with the text,
    // and our token offsets are out of date, so leave the highlight alone.
    if (session.isStale) return;

    const document = session.document;
    const ranges =
      session.state === 'idle'
        ? []
        : session.readRanges.map(
            (r) => new vscode.Range(document.positionAt(r.start), document.positionAt(r.end)),
          );
    for (const editor of editorsFor(session.document)) {
      editor.setDecorations(this.decoration, ranges);
    }
  }

  private clear(document: vscode.TextDocument): void {
    for (const editor of editorsFor(document)) {
      editor.setDecorations(this.decoration, []);
    }
  }
}

function editorsFor(document: vscode.TextDocument): vscode.TextEditor[] {
  return vscode.window.visibleTextEditors.filter((e) => e.document === document);
}
