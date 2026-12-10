// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { extractPage, extractSelection, htmlToMarkdown } from '../../src/browser/extract';
import { tokenize } from '../../src/core/tokenizer/tokenize';

const html = (markup: string) => {
  const div = document.createElement('div');
  div.innerHTML = markup;
  return div;
};
const words = (markdown: string) => tokenize(markdown, 'markdown').map((t) => t.text);

describe('htmlToMarkdown', () => {
  it('keeps headings, paragraphs and list items as blocks', () => {
    const md = htmlToMarkdown(html('<h2>Title</h2><p>One  two</p><ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>'));
    expect(md).toBe('## Title\n\nOne two\n\n- a\n\n- b\n\n- c');
    const tokens = tokenize(md, 'markdown');
    expect(tokens[0]).toMatchObject({ text: 'Title', block: 'heading', startsHeading: 2 });
    expect(tokens.find((t) => t.text === 'c')).toMatchObject({ block: 'listItem', section: 'Title' });
  });

  it('reads page text literally, even when it looks like Markdown', () => {
    const md = htmlToMarkdown(html('<p># not a heading</p><p>1. not a list *nor* [a link](x) &amp; a_b</p>'));
    expect(words(md)).toEqual(['#', 'not', 'a', 'heading', '1.', 'not', 'a', 'list', '*nor*', '[a', 'link](x)', '&', 'a_b']);
  });

  it('keeps emphasis and inline code', () => {
    const tokens = tokenize(htmlToMarkdown(html('<p><b>bold</b> <em>it</em> <code>x`y</code></p>')), 'markdown');
    expect(tokens.map((t) => [t.text, t.emphasis])).toEqual([
      ['bold', 'bold'],
      ['it', 'italic'],
      ['x`y', 'code'],
    ]);
  });

  it('skips scripts, hidden elements and code blocks (by default), and separates blocks inside inline elements', () => {
    const md = htmlToMarkdown(
      html('<p>a<script>evil()</script><span hidden>secret</span></p><pre>code()</pre><a href="#"><div>b</div><div>c</div></a>'),
    );
    expect(words(md)).toEqual(['a', 'b', 'c']);
  });

  it('reads tables cell by cell', () => {
    const md = htmlToMarkdown(html('<table><tr><th>Name</th><th>Age</th></tr><tr><td>Ann</td><td>3</td></tr></table>'));
    const tokens = tokenize(md, 'markdown');
    expect(tokens.map((t) => [t.text, t.block])).toEqual([
      ['Name', 'tableCell'],
      ['Age', 'tableCell'],
      ['Ann', 'tableCell'],
      ['3', 'tableCell'],
    ]);
  });
});

describe('extractSelection', () => {
  it('returns the selected content with its structure', () => {
    document.body.innerHTML = '<h1 id="h">Head</h1><p id="p">Hello world. Bye.</p>';
    const range = document.createRange();
    range.setStartBefore(document.getElementById('h')!);
    range.setEnd(document.getElementById('p')!.firstChild!, 11);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    expect(words(extractSelection(selection))).toEqual(['Head', 'Hello', 'world']);
  });

  it('is empty without a selection', () => {
    window.getSelection()!.removeAllRanges();
    expect(extractSelection(window.getSelection())).toBe('');
  });
});

describe('extractPage', () => {
  it('reads the page text and leaves out navigation-like noise elements', () => {
    document.body.innerHTML = '<p>Short page text.</p><script>x()</script>';
    expect(words(extractPage(document))).toContain('page');
    expect(words(extractPage(document))).not.toContain('x()');
  });
});
