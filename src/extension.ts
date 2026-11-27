/**
 * Entry point. Only wiring here: create the views and the controller,
 * and register commands. Behaviour lives in src/core and src/vscode.
 */
import * as vscode from 'vscode';
import { registerCommands } from './vscode/commands';
import { setContextKeys } from './vscode/context';
import { SessionController } from './vscode/controller';
import { PositionStore } from './vscode/positionStore';
import { FollowScroll } from './vscode/views/followScroll';
import { Highlighter } from './vscode/views/highlighter';
import { ReaderPanel } from './vscode/views/readerPanel';
import { StatusBar } from './vscode/views/statusBar';

export function activate(context: vscode.ExtensionContext): void {
  // The reader panel needs the controller (for its keys) and the controller
  // needs the views, so the panel calls back through this variable.
  let controller: SessionController;

  const readerPanel = new ReaderPanel(
    context.extensionUri,
    (command) => controller[command](), // command names match controller methods
    () => controller.stop(),
  );
  const views = [readerPanel, new Highlighter(), new StatusBar(), new FollowScroll()];
  controller = new SessionController(views, new PositionStore(context.workspaceState));

  setContextKeys(undefined);
  context.subscriptions.push(controller, ...views, ...registerCommands(controller));
}

export function deactivate(): void {}
