import type { Token } from '../token';
import type { ReadOptions } from './elementRules';
import { tokenizeMarkdown } from './markdown';
import { tokenizePlainText } from './plainText';

export interface TokenizerOptions {
  /** Words longer than this are split into several tokens. Default: never split. */
  maxWordLength?: number;
  /** Extra abbreviations (besides the built-in ones) that don't end a sentence. */
  abbreviations?: readonly string[];
  /** Which optional Markdown elements to read. Default: `defaultReadOptions`. */
  read?: ReadOptions;
}

/**
 * Entry point: turns a document into word tokens.
 * `languageId` is VS Code's language id for the document, e.g. "markdown".
 */
export function tokenize(text: string, languageId: string, options: TokenizerOptions = {}): Token[] {
  return languageId === 'markdown'
    ? tokenizeMarkdown(text, options)
    : tokenizePlainText(text, options);
}

/** The tokens that overlap the offsets `start`–`end` (e.g. a selection). */
export function sliceTokens(tokens: readonly Token[], start: number, end: number): Token[] {
  return tokens.filter((t) => t.end > start && t.start < end);
}

/**
 * Index of the token at a document offset: the word containing it, or the
 * next word after it. Returns 0 if the offset is after the last word.
 */
export function tokenIndexAt(tokens: readonly Token[], offset: number): number {
  // Binary search for the first token whose end is after the offset.
  let low = 0;
  let high = tokens.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (tokens[mid].end <= offset) low = mid + 1;
    else high = mid;
  }
  return low < tokens.length ? low : 0;
}
