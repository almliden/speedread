import { describe, expect, it } from 'vitest';
import { tokenize, tokenIndexAt } from '../../src/core/tokenizer/tokenize';
import { splitLongWord } from '../../src/core/tokenizer/words';
import { defaultReadOptions, type ReadOptions } from '../../src/core/tokenizer/elementRules';

const words = (source: string, lang = 'markdown') => tokenize(source, lang).map((t) => t.text);

describe('markdown tokenizer', () => {
  it('splits paragraphs into words and marks paragraph ends', () => {
    const tokens = tokenize('Hello there world.\n\nSecond one.', 'markdown');
    expect(tokens.map((t) => t.text)).toEqual(['Hello', 'there', 'world.', 'Second', 'one.']);
    expect(tokens.map((t) => t.endsParagraph)).toEqual([false, false, true, false, true]);
  });

  it('maps every word to its exact place in the document', () => {
    const source = '# Title\n\nSome *styled* text, a [link](https://x.y) and `code`.\n\n> quoted\n> lines\n\n- item one\n  continues';
    for (const token of tokenize(source, 'markdown')) {
      expect(source.slice(token.start, token.end).replace(/[*`[\]]/g, '')).toBe(
        token.text.replace(/[*`[\]]/g, ''),
      );
    }
  });

  it('skips code blocks, front-matter, images, html and link URLs', () => {
    const source = [
      '---',
      'title: Secret',
      '---',
      'Before ![alt text](img.png) after [visible](https://hidden.example).',
      '',
      '```js',
      'const hidden = 1;',
      '```',
      '',
      'End <span>x</span>',
    ].join('\n');
    expect(words(source)).toEqual(['Before', 'after', 'visible.', 'End', 'x']);
  });

  it('keeps a word whole when it is split across styling', () => {
    expect(words('A **bold**ly written line')).toEqual(['A', 'boldly', 'written', 'line']);
  });

  it('records headings, sections and emphasis', () => {
    const tokens = tokenize('## Getting started\n\nRead **this** first.', 'markdown');
    expect(tokens[0].startsHeading).toBe(2);
    expect(tokens[1].endsParagraph).toBe(true);
    expect(tokens.at(-1)!.section).toBe('Getting started');
    expect(tokens.find((t) => t.text === 'this')!.emphasis).toBe('bold');
  });

  it('flags clause and sentence ends', () => {
    const tokens = tokenize('One, two. "Three?"', 'markdown');
    expect(tokens.map((t) => [t.endsClause, t.endsSentence])).toEqual([
      [true, false],
      [false, true],
      [false, true],
    ]);
  });

  it('returns no tokens for an empty document', () => {
    expect(tokenize('', 'markdown')).toEqual([]);
  });
});

describe('plain text tokenizer', () => {
  it('splits on blank lines into paragraphs', () => {
    const tokens = tokenize('one two\nthree\n\n\nfour', 'plaintext');
    expect(tokens.map((t) => t.text)).toEqual(['one', 'two', 'three', 'four']);
    expect(tokens.map((t) => t.endsParagraph)).toEqual([false, false, true, true]);
  });
});

describe('tokenIndexAt', () => {
  const tokens = tokenize('alpha beta gamma', 'markdown'); // offsets 0-5, 6-10, 11-16

  it('finds the word containing the offset', () => {
    expect(tokenIndexAt(tokens, 7)).toBe(1);
  });
  it('finds the next word when the offset is between words', () => {
    expect(tokenIndexAt(tokens, 5)).toBe(1);
  });
  it('wraps to the start when the offset is past the last word', () => {
    expect(tokenIndexAt(tokens, 100)).toBe(0);
  });
});

describe('long words', () => {
  it('splits at hyphens, joining short pieces while they fit', () => {
    expect(splitLongWord('state-of-the-art-technology', 14).map((p) => p.text)).toEqual([
      'state-of-the-',
      'art-technology',
    ]);
  });

  it('cuts words without hyphens into even chunks', () => {
    expect(splitLongWord('internationalization', 14).map((p) => p.text)).toEqual(['internatio-', 'nalization']);
    expect(splitLongWord('short', 14).map((p) => p.text)).toEqual(['short']);
  });

  it('maps the parts to the document and pauses only after the last part', () => {
    const source = 'An internationalization, really.';
    const tokens = tokenize(source, 'markdown', { maxWordLength: 14 });
    // The comma counts towards the length: 21 characters → two parts of 11.
    expect(tokens.map((t) => t.text)).toEqual(['An', 'internation-', 'alization,', 'really.']);
    expect(source.slice(tokens[1].start, tokens[1].end)).toBe('internation');
    expect(source.slice(tokens[2].start, tokens[2].end)).toBe('alization,');
    expect(tokens[1].endsClause).toBe(false);
    expect(tokens[2].endsClause).toBe(true);
  });
});

describe('optional elements', () => {
  const read = (overrides: Partial<ReadOptions>) => ({ read: { ...defaultReadOptions, ...overrides } });
  const texts = (source: string, overrides: Partial<ReadOptions> = {}) =>
    tokenize(source, 'markdown', read(overrides)).map((t) => t.text);

  it('reads tables cell by cell, pausing briefly between cells and longer after rows', () => {
    const source = '| Name | Role |\n|---|---|\n| Ada | Count, first |';
    const tokens = tokenize(source, 'markdown');
    expect(tokens.map((t) => t.text)).toEqual(['Name', 'Role', 'Ada', 'Count,', 'first']);
    expect(tokens.map((t) => [t.endsClause, t.endsParagraph])).toEqual([
      [true, false],
      [false, true],
      [true, false],
      [true, false],
      [false, true],
    ]);
    expect(tokens.every((t) => t.block === 'tableCell')).toBe(true);
    for (const t of tokens) expect(source.slice(t.start, t.end)).toBe(t.text);
  });

  it('can skip tables', () => {
    expect(texts('Before\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\nAfter', { tables: false })).toEqual(['Before', 'After']);
  });

  it('can read code blocks', () => {
    const source = 'Text\n\n```js\nconst x = 1;\n```';
    const tokens = tokenize(source, 'markdown', read({ codeBlocks: true }));
    expect(tokens.map((t) => t.text)).toEqual(['Text', 'const', 'x', '=', '1;']);
    const code = tokens.slice(1);
    expect(code.every((t) => t.block === 'code' && t.emphasis === 'code')).toBe(true);
    for (const t of code) expect(source.slice(t.start, t.end)).toBe(t.text);
  });

  it('can skip inline code', () => {
    expect(texts('run `npm test` now', { inlineCode: false })).toEqual(['run', 'now']);
  });

  it('can read image alt text', () => {
    expect(texts('see ![a cat](cat.png) here', { imageAltText: true })).toEqual(['see', 'a', 'cat', 'here']);
    expect(texts('see ![a cat](cat.png) here')).toEqual(['see', 'here']);
  });
});

describe('block types', () => {
  it('marks words in headings, list items and paragraphs', () => {
    const tokens = tokenize('# Title\n\n- one two\n- three\n  1. nested\n\n> Quoted.\n\nAfter.', 'markdown');
    expect(tokens.map((t) => [t.text, t.block])).toEqual([
      ['Title', 'heading'],
      ['one', 'listItem'],
      ['two', 'listItem'],
      ['three', 'listItem'],
      ['nested', 'listItem'],
      ['Quoted.', 'paragraph'],
      ['After.', 'paragraph'],
    ]);
  });
});

describe('abbreviations', () => {
  it('do not end sentences', () => {
    const tokens = tokenize('Use e.g. this, see Dr. Who and J. Doe. Then t.ex. Swedish. Done.', 'markdown');
    const ends = tokens.filter((t) => t.endsSentence).map((t) => t.text);
    expect(ends).toEqual(['Doe.', 'Swedish.', 'Done.']);
  });

  it('can be extended', () => {
    const tokens = tokenize('See pp. 4 and ff. more.', 'markdown', { abbreviations: ['ff.'] });
    expect(tokens.filter((t) => t.endsSentence).map((t) => t.text)).toEqual(['more.']);
  });

  it('still get the paragraph pause at the end of a paragraph', () => {
    const tokens = tokenize('Fruit, nuts, etc.\n\nNext', 'markdown');
    expect(tokens[2].endsParagraph).toBe(true);
  });
});

describe('plain text list items', () => {
  it('reads list items as their own blocks, without the markers', () => {
    const source = 'Intro line\n- first item\n- second\n  continued\n3) third\n\nAfter';
    const tokens = tokenize(source, 'plaintext');
    expect(tokens.map((t) => [t.text, t.block, t.endsParagraph])).toEqual([
      ['Intro', 'paragraph', false],
      ['line', 'paragraph', true],
      ['first', 'listItem', false],
      ['item', 'listItem', true],
      ['second', 'listItem', false],
      ['continued', 'listItem', true],
      ['third', 'listItem', true],
      ['After', 'paragraph', true],
    ]);
    for (const t of tokens) expect(source.slice(t.start, t.end)).toBe(t.text);
  });
});
