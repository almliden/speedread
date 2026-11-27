import type * as vscode from 'vscode';
import type { ReadingSession } from '../session';

/**
 * A view shows a session. Views live for the whole time the extension runs;
 * `bind` connects one to a session, and disposing the returned value
 * disconnects it (the view should then return to its idle look).
 *
 * To add a view: implement this interface and add it to the list in extension.ts.
 */
export interface View extends vscode.Disposable {
  bind(session: ReadingSession): vscode.Disposable;
}
