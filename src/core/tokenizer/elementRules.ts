/**
 * What to do with each kind of Markdown node.
 *
 * Node type names come from mdast (https://github.com/syntax-tree/mdast).
 * To change how an element is read by default, change its entry here.
 * Elements the user can switch on and off are in `ReadOptions` below.
 *
 *  - skip:      ignore the node and everything inside it
 *  - container: holds blocks (lists, quotes) – just look inside
 *  - row:       a table row – each child is a cell, read like a short block
 *  - block:     a unit of text (paragraph, heading, cell, code block); its last word ends a paragraph
 *  - inline:    styling or links inside a block – read the children
 *  - text:      a leaf whose `value` (or image `alt`) is read
 *  - break:     a hard line break – acts as a space between words
 */
export type ElementRule = 'skip' | 'container' | 'row' | 'block' | 'inline' | 'text' | 'break';

/** Elements the user can choose to read or skip (settings `speedread.read.*`). */
export interface ReadOptions {
  codeBlocks: boolean;
  tables: boolean;
  inlineCode: boolean;
  imageAltText: boolean;
}

export const defaultReadOptions: ReadOptions = {
  codeBlocks: false,
  tables: true,
  inlineCode: true,
  imageAltText: false,
};

const baseRules: Record<string, ElementRule> = {
  // Structure
  root: 'container',
  blockquote: 'container',
  list: 'container',
  listItem: 'container',
  footnoteDefinition: 'container',
  table: 'container',
  tableRow: 'row',

  // Blocks
  paragraph: 'block',
  heading: 'block',
  tableCell: 'block',
  code: 'block', // fenced and indented code blocks (when read)

  // Inline
  emphasis: 'inline',
  strong: 'inline',
  delete: 'inline',
  link: 'inline', // reads the link text; the URL is never read
  linkReference: 'inline',

  // Leaves
  text: 'text',
  inlineCode: 'text',
  image: 'text', // reads the alt text (when read)
  imageReference: 'text',
  break: 'break',

  // Never read
  yaml: 'skip', // front-matter
  toml: 'skip',
  html: 'skip',
  definition: 'skip', // [id]: https://…
  footnoteReference: 'skip',
  thematicBreak: 'skip',
};

/** The rules table for a set of read options. */
export function elementRulesFor(options: ReadOptions = defaultReadOptions): Record<string, ElementRule> {
  const rules = { ...baseRules };
  if (!options.codeBlocks) rules.code = 'skip';
  if (!options.tables) rules.table = 'skip';
  if (!options.inlineCode) rules.inlineCode = 'skip';
  if (!options.imageAltText) rules.image = rules.imageReference = 'skip';
  return rules;
}

/** Rule for node types not listed above: look inside if it has children. */
export const unknownElementRule: ElementRule = 'container';
