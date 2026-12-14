/**
 * Turns web page content into Markdown for the core tokenizer, so headings,
 * list items, emphasis, code and tables are read the same way as in a
 * Markdown file. Only structure that matters for reading is kept.
 */
import { Readability } from '@mozilla/readability';

/** Elements that are never read. */
const SKIP = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED',
  'VIDEO', 'AUDIO', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'HR', 'HEAD', 'MATH',
]);

/** Elements that start a new block. Anything else is inline. */
const BLOCK = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BODY', 'CAPTION', 'DD', 'DETAILS', 'DIALOG', 'DIV',
  'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5',
  'H6', 'HEADER', 'HGROUP', 'HTML', 'LEGEND', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION',
  'SUMMARY', 'TABLE', 'UL',
]);

/** The main article of a page as Markdown (via Readability), or the whole body if none is found. */
export function extractPage(doc: Document): string {
  try {
    const article = new Readability(doc.cloneNode(true) as Document).parse();
    if (article?.content) {
      const container = doc.createElement('div');
      container.innerHTML = article.content;
      const title = article.title?.trim();
      const body = htmlToMarkdown(container);
      // Readability usually leaves the title out of the content: read it first.
      const startsWithTitle = title && container.querySelector('h1')?.textContent?.trim() === title;
      if (body.trim()) return title && !startsWithTitle ? `# ${escape(title)}\n\n${body}` : body;
    }
  } catch {
    // Fall back to the whole page below.
  }
  return doc.body ? htmlToMarkdown(doc.body) : '';
}

/** The selected part of the page as Markdown. Empty if nothing is selected. */
export function extractSelection(selection: Selection | null): string {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return '';
  const container = document.createElement('div');
  for (let i = 0; i < selection.rangeCount; i++) {
    container.appendChild(selection.getRangeAt(i).cloneContents());
  }
  const markdown = htmlToMarkdown(container);
  // Selections inside text fields don't show up as DOM content.
  return markdown.trim() ? markdown : plainTextToMarkdown(selection.toString());
}

/** Plain text (e.g. from a context-menu selection) as Markdown: one paragraph per blank-line-separated block. */
export function plainTextToMarkdown(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((block) => escape(collapse(block)))
    .filter(Boolean)
    .join('\n\n');
}

/** Converts an element's content to Markdown blocks separated by blank lines. */
export function htmlToMarkdown(root: Node): string {
  const blocks: string[] = [];
  let paragraph = '';

  const flush = () => {
    const text = paragraph.replace(/\s+/g, ' ').trim();
    if (text) blocks.push(text);
    paragraph = '';
  };

  const walk = (node: Node): void => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        paragraph += escape(child.textContent ?? '');
        continue;
      }
      if (!(child instanceof Element) || isHidden(child)) continue;
      const tag = child.tagName.toUpperCase();
      if (SKIP.has(tag)) continue;
      if (!BLOCK.has(tag)) {
        paragraph += inline(child);
        continue;
      }
      flush();
      if (/^H[1-6]$/.test(tag)) {
        const text = collapse(inlineChildren(child));
        if (text) blocks.push(`${'#'.repeat(Number(tag[1]))} ${text}`);
      } else if (tag === 'UL' || tag === 'OL') {
        listItems(child, blocks);
      } else if (tag === 'PRE') {
        blocks.push(codeBlock(child.textContent ?? ''));
      } else if (tag === 'TABLE') {
        const table = tableMarkdown(child as HTMLTableElement);
        if (table) blocks.push(table);
      } else {
        walk(child);
        flush();
      }
    }
  };

  /** List items become "- " lines. Nested lists are flattened into items of their own. */
  const listItems = (list: Element, out: string[]): void => {
    for (const item of Array.from(list.children)) {
      if (item.tagName.toUpperCase() !== 'LI' || isHidden(item)) continue;
      const nested: Element[] = [];
      const inner: string[] = [];
      for (const child of Array.from(item.childNodes)) {
        if (child instanceof Element && ['UL', 'OL'].includes(child.tagName.toUpperCase())) {
          nested.push(child);
        } else if (child.nodeType === Node.TEXT_NODE) {
          inner.push(escape(child.textContent ?? ''));
        } else if (child instanceof Element && !isHidden(child) && !SKIP.has(child.tagName.toUpperCase())) {
          inner.push(` ${inlineChildren(child)} `);
        }
      }
      const text = collapse(inner.join(''));
      if (text) out.push(`- ${text}`);
      for (const list of nested) listItems(list, out);
    }
  };

  walk(root);
  flush();
  return blocks.join('\n\n');
}

/** Markdown for an inline element and its content. */
function inline(element: Element): string {
  const tag = element.tagName.toUpperCase();
  switch (tag) {
    case 'BR':
      return ' ';
    case 'IMG': {
      const alt = collapse(element.getAttribute('alt') ?? '');
      return alt ? `![${escape(alt)}]()` : '';
    }
    case 'CODE':
    case 'KBD':
    case 'SAMP':
      return inlineCode(element.textContent ?? '');
    case 'STRONG':
    case 'B':
      return wrap(inlineChildren(element), '**');
    case 'EM':
    case 'I':
      return wrap(inlineChildren(element), '*');
    default:
      return inlineChildren(element);
  }
}

function inlineChildren(element: Element): string {
  let text = '';
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) text += escape(child.textContent ?? '');
    else if (child instanceof Element && !isHidden(child) && !SKIP.has(child.tagName.toUpperCase())) {
      // Block elements inside inline ones (e.g. a <div> in a link) still separate words.
      text += BLOCK.has(child.tagName.toUpperCase()) ? ` ${inlineChildren(child)} ` : inline(child);
    }
  }
  return text;
}

/** Wraps text in emphasis markers, keeping surrounding spaces outside the markers. */
function wrap(text: string, marker: string): string {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return match[2] ? `${match[1]}${marker}${match[2]}${marker}${match[3]}` : text;
}

function inlineCode(code: string): string {
  const text = collapse(code);
  if (!text) return '';
  const fence = '`'.repeat(longestRun(text, '`') + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

function codeBlock(code: string): string {
  const fence = '`'.repeat(Math.max(3, longestRun(code, '`') + 1));
  return `${fence}\n${code.replace(/\n$/, '')}\n${fence}`;
}

function tableMarkdown(table: HTMLTableElement): string {
  const rows = Array.from(table.rows)
    .map((row) => Array.from(row.cells).map((cell) => collapse(inlineChildren(cell))))
    .filter((cells) => cells.some(Boolean));
  if (rows.length === 0) return '';
  const width = Math.max(...rows.map((cells) => cells.length));
  const line = (cells: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => cells[i] || ' ').join(' | ')} |`;
  return [line(rows[0]), line(Array(width).fill('---')), ...rows.slice(1).map(line)].join('\n');
}

function isHidden(element: Element): boolean {
  if (element.hasAttribute('hidden') || element.getAttribute('aria-hidden') === 'true') return true;
  const style = (element as HTMLElement).style;
  return style?.display === 'none' || style?.visibility === 'hidden';
}

/** Backslash-escapes Markdown punctuation, so page text is read literally. */
function escape(text: string): string {
  return text.replace(/[\\`*_{}[\]()#+\-.!|<>~&$=:]/g, '\\$&');
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function longestRun(text: string, char: string): number {
  let longest = 0;
  let current = 0;
  for (const c of text) {
    current = c === char ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}
