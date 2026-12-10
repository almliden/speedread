// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { extractPage, extractSelection } from '../../src/browser/extract';
import { buildTextIndex, indexPositionAt, mapKeys, mapTokens, rangeFor } from '../../src/browser/pageText';
import { BrowserSession } from '../../src/browser/session';
import { groupWords } from '../../src/core/player/grouping';
import { defaultSettings } from '../../src/core/settings';
import { tokenize } from '../../src/core/tokenizer/tokenize';

describe('mapKeys', () => {
  it('finds words in order, skipping text that is not read', () => {
    expect(mapKeys(['read', 'this', 'one', 'two'], 'readthisonecodecodetwo')).toEqual([
      { start: 0, end: 4 },
      { start: 4, end: 8 },
      { start: 8, end: 11 },
      { start: 19, end: 22 },
    ]);
  });

  it("leaves out words it can't find, and keeps going", () => {
    expect(mapKeys(['one', 'missing', 'two', ''], 'onetwo')).toEqual([
      { start: 0, end: 3 },
      undefined,
      { start: 3, end: 6 },
      undefined,
    ]);
  });

  it("doesn't start on a stray copy of the first word, e.g. in a menu", () => {
    const text = 'the' + 'x'.repeat(100) + 'thecatsat';
    expect(mapKeys(['the', 'cat', 'sat'], text)[0]!.start).toBe(103);
  });
});

describe('mapping tokens to the page', () => {
  const tokensOf = (markdown: string) => tokenize(markdown, 'markdown');

  it('maps extracted words back to the live page, ignoring navigation and escapes', () => {
    document.body.innerHTML =
      '<nav>Home · Reading</nav><main><h1>Reading fast</h1><p>Read <b>this</b> (and 1.5 more) e.g. now!</p></main>';
    const markdown = extractPage(document);
    const tokens = tokensOf(markdown);
    const index = buildTextIndex(document.body);
    const spans = mapTokens(tokens, markdown, index);

    expect(spans.every(Boolean)).toBe(true);
    const text = (a: number, b: number) => rangeFor(index, spans, a, b)!.toString();
    expect(text(0, 1)).toBe('Reading fast');
    expect(tokens.map((t) => t.text)).toContain('(and');
    expect(text(2, tokens.length - 1)).toBe('Read this (and 1.5 more) e.g. now!');
  });

  it('maps word groups and split long words', () => {
    document.body.innerHTML = '<p>Internationalization is a really long word.</p>';
    const markdown = extractPage(document);
    const tokens = groupWords(tokenize(markdown, 'markdown', { maxWordLength: 10 }), 2);
    const index = buildTextIndex(document.body);
    const spans = mapTokens(tokens, markdown, index);
    expect(spans.every(Boolean)).toBe(true);
    expect(rangeFor(index, spans, tokens.length - 1, tokens.length - 1)!.toString()).toMatch(/word\.$/);
  });

  it('starts a selection at its place on the page, not at an earlier copy of the same words', () => {
    document.body.innerHTML = '<p id="a">Same words here.</p><p id="b">Same words here.</p>';
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('b')!);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const markdown = extractSelection(selection);

    const index = buildTextIndex(document.body);
    const from = indexPositionAt(index, range.startContainer, range.startOffset);
    const spans = mapTokens(tokensOf(markdown), markdown, index, from);
    const marked = rangeFor(index, spans, 0, 2)!;
    expect(marked.startContainer.parentElement!.id).toBe('b');
  });
});

describe('BrowserSession read stretches', () => {
  it('keeps what was read marked when jumping, without marking skipped words', () => {
    const session = new BrowserSession('one two three four five six', { ...defaultSettings, rampUpWords: 0 }, false);
    session.start(0);
    session.jump(() => 1);
    session.jump(() => 4);
    expect(session.readStretches).toEqual([
      { from: 0, to: 1 },
      { from: 4, to: 4 },
    ]);
    session.jump(() => 2);
    session.jump(() => 3);
    expect(session.readStretches).toEqual([{ from: 0, to: 4 }]);
    session.dispose();
  });
});
