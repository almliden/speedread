import { fromMarkdown } from 'mdast-util-from-markdown';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { frontmatter } from 'micromark-extension-frontmatter';
import { gfm } from 'micromark-extension-gfm';
import type { BlockType, Token } from '../token';
import { elementRulesFor, unknownElementRule, type ElementRule } from './elementRules';
import type { TokenizerOptions } from './tokenize';
import { appendSpace, appendText, emptyRun, splitWords, wordOptions, type TextRun } from './words';

/** The parts of an mdast node this tokenizer uses. */
interface MdNode {
  type: string;
  children?: MdNode[];
  value?: string;
  alt?: string | null;
  depth?: number;
  position?: { start: { offset?: number }; end: { offset?: number } };
}

/** Block types named by the node itself; anything else is a paragraph. */
const blockTypes: Record<string, BlockType> = {
  heading: 'heading',
  tableCell: 'tableCell',
  code: 'code',
};

/** Turns Markdown source into word tokens, following the element rules. */
export function tokenizeMarkdown(source: string, options: TokenizerOptions = {}): Token[] {
  const tree = fromMarkdown(source, {
    extensions: [gfm(), frontmatter(['yaml', 'toml'])],
    mdastExtensions: [gfmFromMarkdown(), frontmatterFromMarkdown(['yaml', 'toml'])],
  }) as unknown as MdNode;

  const rules = elementRulesFor(options.read);
  const words = wordOptions(options);
  const ruleFor = (node: MdNode): ElementRule => rules[node.type] ?? unknownElementRule;

  const tokens: Token[] = [];
  let section: string | undefined;

  /**
   * Reads one block. `inListItem` marks words inside list items, so they get
   * the list-item pause. `endsParagraph` is false for table cells that
   * aren't the last in their row (they end with a clause pause instead).
   */
  const readBlock = (block: MdNode, inListItem: boolean, endsParagraph = true): void => {
    const run = emptyRun();
    if (block.children) {
      collectInline(block, run, undefined, source, ruleFor);
    } else {
      // A leaf block, like a code block: read its value.
      const [start, end] = offsets(block);
      appendText(run, block.value ?? '', start, end, source, 'code');
    }
    const blockTokens = splitWords(run, endsParagraph, words);
    if (blockTokens.length === 0) return;

    if (block.type === 'heading') {
      blockTokens[0].startsHeading = block.depth;
      section = blockTokens.map((t) => t.text).join(' ');
    }
    if (!endsParagraph) blockTokens[blockTokens.length - 1].endsClause = true;

    const type = blockTypes[block.type] ?? (inListItem ? 'listItem' : 'paragraph');
    for (const token of blockTokens) {
      token.block = type;
      token.section = section;
    }
    tokens.push(...blockTokens);
  };

  const visit = (node: MdNode, inListItem: boolean): void => {
    switch (ruleFor(node)) {
      case 'skip':
        return;
      case 'container':
        node.children?.forEach((child) => visit(child, inListItem || node.type === 'listItem'));
        return;
      case 'row': {
        const cells = node.children ?? [];
        cells.forEach((cell, i) => readBlock(cell, inListItem, i === cells.length - 1));
        return;
      }
      case 'block':
        readBlock(node, inListItem);
        return;
      default:
        // Inline content outside a block (unusual): read it as its own block.
        readBlock({ type: 'paragraph', children: [node] }, inListItem);
    }
  };

  visit(tree, false);
  return tokens;
}

function collectInline(
  node: MdNode,
  run: TextRun,
  emphasis: Token['emphasis'],
  source: string,
  ruleFor: (node: MdNode) => ElementRule,
): void {
  for (const child of node.children ?? []) {
    const [start, end] = offsets(child);

    switch (ruleFor(child)) {
      case 'text':
        appendText(
          run,
          child.value ?? child.alt ?? '',
          start,
          end,
          source,
          child.type === 'inlineCode' ? 'code' : emphasis,
        );
        break;
      case 'skip':
      case 'break':
        // Keep words on either side apart, e.g. "one<br>two".
        appendSpace(run, start);
        break;
      default:
        collectInline(child, run, emphasisFor(child) ?? emphasis, source, ruleFor);
    }
  }
}

function offsets(node: MdNode): [number, number] {
  const start = node.position?.start.offset ?? 0;
  return [start, node.position?.end.offset ?? start];
}

function emphasisFor(node: MdNode): Token['emphasis'] {
  if (node.type === 'strong') return 'bold';
  if (node.type === 'emphasis') return 'italic';
  return undefined;
}
