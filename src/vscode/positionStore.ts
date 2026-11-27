import type * as vscode from 'vscode';

/** Where reading stopped in a file. */
export interface SavedPosition {
  /** Document offset of the word reading stopped at. */
  offset: number;
  /** 0–1, how far through the file that was (shown when offering to continue). */
  progress: number;
}

const KEY = 'speedread.positions';
/** Keep at most this many files, dropping the oldest. */
const MAX_FILES = 200;

/**
 * Remembers where reading stopped in each file, per workspace.
 * Backed by VS Code's workspaceState, so it survives restarts.
 */
export class PositionStore {
  constructor(private readonly state: vscode.Memento) {}

  get(uri: vscode.Uri): SavedPosition | undefined {
    return this.all()[uri.toString()];
  }

  save(uri: vscode.Uri, position: SavedPosition): Thenable<void> {
    const positions = this.all();
    delete positions[uri.toString()]; // re-insert so it becomes the newest
    positions[uri.toString()] = position;
    const keys = Object.keys(positions);
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) delete positions[old];
    return this.state.update(KEY, positions);
  }

  clear(uri: vscode.Uri): Thenable<void> {
    const positions = this.all();
    delete positions[uri.toString()];
    return this.state.update(KEY, positions);
  }

  private all(): Record<string, SavedPosition> {
    return { ...this.state.get<Record<string, SavedPosition>>(KEY, {}) };
  }
}
