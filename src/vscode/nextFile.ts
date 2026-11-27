import * as vscode from 'vscode';

/**
 * Finding the file to read after this one, for `speedread.atEnd: "nextFile"`:
 * the next file in the same folder with the same extension, in the order a
 * file explorer shows them (so "2.md" comes before "10.md").
 */

/** The name after `current` among `names` with the same extension, if any. */
export function nextName(names: readonly string[], current: string): string | undefined {
  const extension = extensionOf(current);
  const sorted = names
    .filter((name) => extensionOf(name) === extension)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  const index = sorted.indexOf(current);
  return index === -1 ? undefined : sorted[index + 1];
}

/** The next file after `uri` in its folder, or undefined if it's the last. */
export async function findNextFile(uri: vscode.Uri): Promise<vscode.Uri | undefined> {
  const slash = uri.path.lastIndexOf('/');
  const folder = uri.with({ path: uri.path.slice(0, slash) });
  const current = uri.path.slice(slash + 1);
  const entries = await vscode.workspace.fs.readDirectory(folder);
  const files = entries.filter(([, type]) => type === vscode.FileType.File).map(([name]) => name);
  const next = nextName(files, current);
  return next === undefined ? undefined : uri.with({ path: `${folder.path}/${next}` });
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
}
