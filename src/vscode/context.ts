import * as vscode from 'vscode';
import type { PlayerState } from '../core/player/player';

/**
 * Sets the when-clause keys used in package.json keybindings:
 *  - speedread.active:  a session is running (playing, paused or finished)
 *  - speedread.playing: words are being shown right now
 */
export function setContextKeys(state: PlayerState | undefined): void {
  const active = state !== undefined && state !== 'idle';
  vscode.commands.executeCommand('setContext', 'speedread.active', active);
  vscode.commands.executeCommand('setContext', 'speedread.playing', state === 'playing');
}
