import type { Token } from '../token';
import { abbreviationSet, isAbbreviation } from './abbreviations';

/**
 * A piece of text whose characters are mapped back to document offsets.
 * `offsets[i]` is the document offset of `text[i]`.
 *
 * Tokenizers build one TextRun per block (paragraph, heading, …) by gluing
 * together the text of its inline nodes. Splitting the whole run at once means
 * a word split across nodes (like `**bold**ly`) still becomes one word.
 */
export interface TextRun {
  text: string;
  offsets: number[];
  /** Emphasis per character (same length as `text`), if any. */
  emphasis: (Token['emphasis'] | undefined)[];
}

export function emptyRun(): TextRun {
  return { text: '', offsets: [], emphasis: [] };
}

/** Adds text to a run. `start`/`end` are the document offsets of the source. */
export function appendText(
  run: TextRun,
  text: string,
  start: number,
  end: number,
  source: string,
  emphasis?: Token['emphasis'],
): void {
  // The parsed text can differ from the document: escapes (\*), entities
  // (&amp;), and line prefixes in quotes and lists ("> ", indentation).
  // So find each character in the source in order, skipping source
  // characters that aren't part of the text.
  let cursor = start;
  for (const char of text) {
    const found = source.indexOf(char, cursor);
    const offset = found !== -1 && found < end ? found : Math.min(cursor, end - 1);
    if (found !== -1 && found < end) cursor = found + char.length;
    for (let i = 0; i < char.length; i++) {
      // A character outside the Basic Multilingual Plane is two UTF-16 units.
      run.text += char[i];
      run.offsets.push(offset + i);
      run.emphasis.push(emphasis);
    }
  }
}

/** Adds a word separator (used for line breaks between inline nodes). */
export function appendSpace(run: TextRun, offset: number): void {
  run.text += ' ';
  run.offsets.push(offset);
  run.emphasis.push(undefined);
}

const SENTENCE_END = /[.!?…]["'”’)\]]*$/;
const CLAUSE_END = /[,;:—–]["'”’)\]]*$/;

/** Options for splitting words, prepared once per document. */
export interface WordOptions {
  /** Words longer than this are split into several tokens. */
  maxWordLength: number;
  /** Words that end with "." without ending a sentence. */
  abbreviations: ReadonlySet<string>;
}

export function wordOptions(options: { maxWordLength?: number; abbreviations?: readonly string[] }): WordOptions {
  return {
    maxWordLength: options.maxWordLength ?? Infinity,
    abbreviations: abbreviationSet(options.abbreviations),
  };
}

const defaultWordOptions = wordOptions({});

/**
 * Splits a run into word tokens. The last word is marked `endsParagraph`
 * when `isBlockEnd` is true. Words longer than `maxWordLength` are split
 * into several tokens (see `splitLongWord`). Abbreviations don't end sentences.
 */
export function splitWords(
  run: TextRun,
  isBlockEnd: boolean,
  options: WordOptions = defaultWordOptions,
): Token[] {
  const tokens: Token[] = [];
  for (const match of run.text.matchAll(/\S+/g)) {
    const word = match[0];
    const wordStart = match.index!;
    const parts = splitLongWord(word, options.maxWordLength);
    const endsSentence = SENTENCE_END.test(word) && !isAbbreviation(word, options.abbreviations);
    parts.forEach((part, i) => {
      const isLastPart = i === parts.length - 1;
      const first = wordStart + part.from;
      const last = wordStart + part.to - 1;
      tokens.push({
        text: part.text,
        start: run.offsets[first],
        end: run.offsets[last] + 1,
        // Punctuation belongs to the end of the word, so only its last part pauses.
        endsClause: isLastPart && CLAUSE_END.test(word),
        endsSentence: isLastPart && endsSentence,
        endsParagraph: false,
        block: 'paragraph',
        emphasis: run.emphasis[first],
      });
    });
  }
  if (isBlockEnd && tokens.length > 0) {
    tokens[tokens.length - 1].endsParagraph = true;
  }
  return tokens;
}

/** A part of a word: characters `from`–`to` of the word, and the text to display. */
export interface WordPart {
  from: number;
  to: number;
  text: string;
}

/**
 * Splits a word longer than `max` characters into readable parts:
 *  1. after hyphens, joining short pieces back together while they fit
 *     ("state-of-the-art-technology" → "state-of-the-", "art-technology")
 *  2. any part still too long is cut into even chunks ending in "-"
 *     ("internationalization" → "internatio-", "nalization")
 */
export function splitLongWord(word: string, max: number): WordPart[] {
  if (word.length <= max) return [{ from: 0, to: word.length, text: word }];

  // 1. Pieces ending after each inner hyphen.
  const pieces: [number, number][] = [];
  let start = 0;
  for (let i = 1; i < word.length - 1; i++) {
    if (word[i] === '-') {
      pieces.push([start, i + 1]);
      start = i + 1;
    }
  }
  pieces.push([start, word.length]);

  // Join neighbouring pieces while they fit.
  const joined: [number, number][] = [];
  for (const piece of pieces) {
    const previous = joined.at(-1);
    if (previous && piece[1] - previous[0] <= max) previous[1] = piece[1];
    else joined.push([...piece]);
  }

  // 2. Cut pieces that are still too long into even chunks.
  const parts: WordPart[] = [];
  for (const [from, to] of joined) {
    const length = to - from;
    if (length <= max) {
      parts.push({ from, to, text: word.slice(from, to) });
      continue;
    }
    // Leave room for the added "-" on every chunk but the last.
    const count = Math.ceil(length / (max - 1));
    const size = Math.ceil(length / count);
    for (let chunkStart = from; chunkStart < to; chunkStart += size) {
      const chunkEnd = Math.min(to, chunkStart + size);
      const text = word.slice(chunkStart, chunkEnd) + (chunkEnd < to ? '-' : '');
      parts.push({ from: chunkStart, to: chunkEnd, text });
    }
  }
  return parts;
}
