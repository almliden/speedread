import * as vscode from 'vscode';
import type { SessionController } from './controller';

/**
 * Maps command ids (declared in package.json under contributes.commands)
 * to controller methods. To add a command: declare it in package.json,
 * then add a line here.
 */
export function registerCommands(controller: SessionController): vscode.Disposable[] {
  const commands: Record<string, () => unknown> = {
    'speedread.toggle': () => controller.toggle(),
    'speedread.startAtCursor': () => controller.startAtCursor(),
    'speedread.continue': () => controller.continueWhereLeftOff(),
    'speedread.stop': () => controller.stop(),
    'speedread.faster': () => controller.faster(),
    'speedread.slower': () => controller.slower(),
    'speedread.stepBack': () => controller.stepBack(),
    'speedread.stepForward': () => controller.stepForward(),
    'speedread.previousSentence': () => controller.previousSentence(),
    'speedread.nextSentence': () => controller.nextSentence(),
    'speedread.previousParagraph': () => controller.previousParagraph(),
    'speedread.nextParagraph': () => controller.nextParagraph(),
  };
  return Object.entries(commands).map(([id, run]) => vscode.commands.registerCommand(id, run));
}
