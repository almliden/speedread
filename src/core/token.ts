/** The kind of block a word is in. Timing rules use it to pick the right pause. */
export type BlockType = 'paragraph' | 'heading' | 'listItem' | 'tableCell' | 'code';

/**
 * A Token is one word to display, plus facts about where it is and what it is.
 *
 * The tokenizer *describes* words; it never decides how long to show them.
 * Timing rules read these flags (e.g. `endsParagraph`) to decide that.
 */
export interface Token {
  /** The text to display, e.g. "Hello,". */
  text: string;
  /** Character offset in the document where the word starts (inclusive). */
  start: number;
  /** Character offset in the document where the word ends (exclusive). */
  end: number;

  /** Word ends with , ; : or a dash. */
  endsClause: boolean;
  /** Word ends with . ! ? or an ellipsis. */
  endsSentence: boolean;
  /** Last word of a paragraph, heading or other block. */
  endsParagraph: boolean;

  /** The kind of block the word is in. */
  block: BlockType;
  /** Set on the first word of a heading: the heading level (1–6). */
  startsHeading?: number;
  /** Inline styling of the word, if any. */
  emphasis?: 'bold' | 'italic' | 'code';
  /** Text of the nearest heading above this word. */
  section?: string;
  /** When several words are shown at once (`wordsPerFlash`), the words in this group. */
  parts?: Token[];
}
