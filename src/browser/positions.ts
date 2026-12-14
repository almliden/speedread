/** Remembers where reading stopped, per page (URL without the #fragment), in chrome.storage.local. */

export interface SavedPosition {
  /** Offset of the word in the page's extracted text. */
  offset: number;
  /** 0–1, shown when asking whether to continue. */
  progress: number;
  savedAt: number;
}

const KEY = 'positions';
/** Oldest positions are forgotten beyond this many pages. */
const MAX_PAGES = 200;

export function pageKey(url: string): string {
  return url.split('#')[0];
}

async function all(): Promise<Record<string, SavedPosition>> {
  const result = await chrome.storage.local.get(KEY);
  return (result[KEY] as Record<string, SavedPosition> | undefined) ?? {};
}

export async function getPosition(url: string): Promise<SavedPosition | undefined> {
  return (await all())[pageKey(url)];
}

export async function savePosition(url: string, offset: number, progress: number): Promise<void> {
  const positions = await all();
  positions[pageKey(url)] = { offset, progress, savedAt: Date.now() };
  const keys = Object.keys(positions);
  if (keys.length > MAX_PAGES) {
    keys
      .sort((a, b) => positions[a].savedAt - positions[b].savedAt)
      .slice(0, keys.length - MAX_PAGES)
      .forEach((key) => delete positions[key]);
  }
  await chrome.storage.local.set({ [KEY]: positions });
}

export async function clearPosition(url: string): Promise<void> {
  const positions = await all();
  if (!(pageKey(url) in positions)) return;
  delete positions[pageKey(url)];
  await chrome.storage.local.set({ [KEY]: positions });
}

export async function clearAllPositions(): Promise<void> {
  await chrome.storage.local.remove(KEY);
}

/** Where the reader box was last put (top-left corner, in px from the window's top-left). */
export interface BoxPosition {
  left: number;
  top: number;
}

const BOX_KEY = 'boxPosition';

export async function getBoxPosition(): Promise<BoxPosition | undefined> {
  const value = (await chrome.storage.local.get(BOX_KEY))[BOX_KEY] as BoxPosition | undefined;
  return value && Number.isFinite(value.left) && Number.isFinite(value.top) ? value : undefined;
}

export async function saveBoxPosition(position: BoxPosition): Promise<void> {
  await chrome.storage.local.set({ [BOX_KEY]: position });
}
