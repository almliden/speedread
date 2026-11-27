import type { BlockType, Token } from '../token';
import type { TokenizerOptions } from './tokenize';
import { appendText, emptyRun, splitWords, wordOptions } from './words';

/** A line starting with a bullet or number, like "- item", "* item", "2. item" or "3) item". */
const LIST_MARKER = /^[ \t]*(?:[-*+•]|\d+[.)])[ \t]+/;

/**
 * Tokenizes plain text.
 *  - Paragraphs are separated by blank lines.
 *  - A line starting with a list marker begins a list item; the marker isn't read.
 *    Following lines without a marker continue the item.
 */
export function tokenizePlainText(source: string, options: TokenizerOptions = {}): Token[] {
  const words = wordOptions(options);
  const tokens: Token[] = [];
  let block: { start: number; end: number; type: BlockType } | undefined;

  const flush = () => {
    if (!block) return;
    const run = emptyRun();
    appendText(run, source.slice(block.start, block.end), block.start, block.end, source);
    const blockTokens = splitWords(run, true, words);
    for (const token of blockTokens) token.block = block.type;
    tokens.push(...blockTokens);
    block = undefined;
  };

  let lineStart = 0;
  for (const line of source.split('\n')) {
    const lineEnd = lineStart + line.length;
    const marker = line.match(LIST_MARKER);
    if (line.trim() === '') {
      flush();
    } else if (marker) {
      flush();
      block = { start: lineStart + marker[0].length, end: lineEnd, type: 'listItem' };
    } else if (block) {
      block.end = lineEnd;
    } else {
      block = { start: lineStart, end: lineEnd, type: 'paragraph' };
    }
    lineStart = lineEnd + 1;
  }
  flush();
  return tokens;
}
