/**
 * Finds the words being read in the live page, so read text can be marked.
 *
 * Tokens come from Markdown extracted from a copy of the page (Readability
 * works on a clone), so they can't point at page nodes directly. Instead,
 * both sides are reduced to their letters and digits, and each word is
 * looked up in order in the page's letters and digits. Spacing, punctuation,
 * escapes and Markdown markers then don't matter.
 */
import type { Token } from '../core/token';

/** Letters and digits of a page, each mapped back to its text node and offset. */
export interface TextIndex {
  /** Lower-cased letters and digits, in document order. */
  text: string;
  nodes: Text[];
  /** For each character of `text`: index into `nodes`. */
  nodeOf: number[];
  /** For each character of `text`: offset in its node. */
  offsetOf: number[];
}

/** Text in these elements isn't part of what's read. */
const IGNORED = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'SPEEDREAD-OVERLAY']);
const WORD_CHAR = /[\p{L}\p{N}]/u;

/** Reduces text to lower-cased letters and digits (per UTF-16 unit, like `buildTextIndex`). */
export function wordChars(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) if (WORD_CHAR.test(text[i])) out += foldCase(text[i]);
  return out;
}

/** Lower case, unless that changes the length (keeps the index 1:1 with the page). */
function foldCase(char: string): string {
  const lower = char.toLowerCase();
  return lower.length === char.length ? lower : char;
}

export function buildTextIndex(root: Node): TextIndex {
  const index: TextIndex = { text: '', nodes: [], nodeOf: [], offsetOf: [] };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      for (let el = node.parentElement; el; el = el.parentElement) {
        if (IGNORED.has(el.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const parts: string[] = [];
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const nodeIndex = index.nodes.push(node) - 1;
    const data = node.data;
    for (let i = 0; i < data.length; i++) {
      // Surrogate pairs (e.g. emoji) are never letters we match on; skip them whole.
      const char = data[i];
      if (!WORD_CHAR.test(char)) continue;
      parts.push(foldCase(char));
      index.nodeOf.push(nodeIndex);
      index.offsetOf.push(i);
    }
  }
  index.text = parts.join('');
  return index;
}

/** Position in the index of the first word character at or after a DOM point. */
export function indexPositionAt(index: TextIndex, node: Node, offset: number): number {
  const range = document.createRange();
  // Characters are in document order: binary search for the first one not before the point.
  let low = 0;
  let high = index.text.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    range.setStart(index.nodes[index.nodeOf[mid]], index.offsetOf[mid]);
    range.collapse(true); // setStart alone keeps the old end when moving backwards
    if (range.comparePoint(node, offset) > 0) low = mid + 1; // the point is after this character
    else high = mid;
  }
  return low;
}

export interface Span {
  start: number;
  end: number;
}

/** Accept the first match this close after the previous word found, without checking further. */
const NEAR = 64;
/** How far ahead a word is looked for after the previous word was found (e.g. past a skipped code block). */
const MAX_SKIP = 20000;
/**
 * Words read one after another are adjacent in the letters-and-digits text;
 * only a few characters (like an image's alt text) may sit between them.
 */
const CONFIRM_GAP = 3;

/**
 * Finds each key (a word's letters and digits) in `text`, in order, starting
 * at `from`. A match is accepted right away when it's close after the
 * previous word found. Otherwise (the first word, or after a word that
 * wasn't found) it must be confirmed: two of the next three words follow it
 * directly. So a word in a menu, or a common word further down, doesn't
 * throw the mapping off. Words that aren't found are left undefined.
 */
export function mapKeys(keys: readonly string[], text: string, from = 0): (Span | undefined)[] {
  const spans: (Span | undefined)[] = [];
  let cursor = from;
  /** True when the previous word was found, ending at `cursor`. */
  let anchored = false;

  const confirmed = (i: number, after: number): boolean => {
    let hits = 0;
    let misses = 0;
    for (let j = i + 1; j < keys.length; j++) {
      if (!keys[j]) continue;
      const pos = text.indexOf(keys[j], after);
      if (pos !== -1 && pos - after <= CONFIRM_GAP) {
        after = pos + keys[j].length;
        if (++hits === 2) return true;
      } else if (++misses > 1) {
        return false;
      }
    }
    // Near the end of the text there may be too few words left to check.
    return hits > 0 || misses === 0;
  };

  keys.forEach((key, i) => {
    if (!key) return spans.push(undefined);
    const limit = anchored ? cursor + MAX_SKIP : Infinity;
    let pos = text.indexOf(key, cursor);
    for (let tries = 0; pos !== -1 && pos <= limit && tries < 50; tries++) {
      if ((anchored && pos - cursor <= NEAR) || confirmed(i, pos + key.length)) {
        spans.push({ start: pos, end: pos + key.length });
        cursor = pos + key.length;
        anchored = true;
        return;
      }
      pos = text.indexOf(key, pos + 1);
    }
    spans.push(undefined);
    anchored = false;
  });
  return spans;
}

/** Where each token is in the page index (undefined when it couldn't be found). */
export function mapTokens(tokens: readonly Token[], markdown: string, index: TextIndex, from = 0): (Span | undefined)[] {
  return mapKeys(
    tokens.map((t) => wordChars(markdown.slice(t.start, t.end))),
    index.text,
    from,
  );
}

/**
 * A DOM range covering tokens `first`–`last` (inclusive), using the found
 * tokens nearest inside that stretch. Widened to the whole first and last
 * word, so punctuation and quotes around them are included.
 */
export function rangeFor(
  index: TextIndex,
  spans: readonly (Span | undefined)[],
  first: number,
  last: number,
): Range | undefined {
  let a = first;
  while (a <= last && !spans[a]) a++;
  let b = last;
  while (b >= a && !spans[b]) b--;
  if (a > last || b < a) return undefined;

  const startNode = index.nodes[index.nodeOf[spans[a]!.start]];
  let startOffset = index.offsetOf[spans[a]!.start];
  const endChar = spans[b]!.end - 1;
  const endNode = index.nodes[index.nodeOf[endChar]];
  let endOffset = index.offsetOf[endChar] + 1;
  if (!startNode.isConnected || !endNode.isConnected) return undefined;

  while (startOffset > 0 && !/\s/.test(startNode.data[startOffset - 1])) startOffset--;
  while (endOffset < endNode.data.length && !/\s/.test(endNode.data[endOffset])) endOffset++;

  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}
