/**
 * Marks text on the page: everything read so far, and the current word.
 * Uses the CSS Custom Highlight API, so the page's DOM is never changed.
 */
import type { Token } from '../core/token';
import { buildTextIndex, indexPositionAt, mapTokens, rangeFor, type Span, type TextIndex } from './pageText';
import { defaultReadBackground, defaultReadColor, type DisplaySettings } from './settings';
import type { TokenStretch } from './session';

const READ = 'speedread-read';
const CURRENT = 'speedread-current';

/** The current word: white on dark blue (about 7.5:1 contrast). */
const currentBackground = '#1f4fae';
const currentColor = '#ffffff';

export class PageHighlighter {
  private readonly index: TextIndex;
  private readonly spans: (Span | undefined)[];
  private readonly style: HTMLStyleElement;
  private readonly read = new Highlight();
  private readonly current = new Highlight();

  /**
   * @param startAt Where the text starts on the page (the selection's start);
   *                words are looked for from there.
   */
  constructor(tokens: readonly Token[], markdown: string, startAt?: { node: Node; offset: number }) {
    this.index = buildTextIndex(document.body);
    const from = startAt ? indexPositionAt(this.index, startAt.node, startAt.offset) : 0;
    this.spans = mapTokens(tokens, markdown, this.index, from);
    // The current word's highlight wins where both apply.
    this.current.priority = 1;
    CSS.highlights.set(READ, this.read);
    CSS.highlights.set(CURRENT, this.current);
    this.style = document.createElement('style');
    document.documentElement.appendChild(this.style);
  }

  /** Share of the words that were found on the page (0–1). */
  get coverage(): number {
    return this.spans.length ? this.spans.filter(Boolean).length / this.spans.length : 0;
  }

  setStyle(display: DisplaySettings): void {
    const colour = (value: string, fallback: string) => (value && CSS.supports('color', value) ? value : fallback);
    const background = colour(display.readBackground, defaultReadBackground);
    const color = colour(display.readColor, defaultReadColor);
    this.style.textContent = display.highlightRead
      ? `::highlight(${READ}) { background-color: ${background}; color: ${color}; }
         ::highlight(${CURRENT}) { background-color: ${currentBackground}; color: ${currentColor}; }`
      : '';
  }

  /** Marks the read stretches and the current word. Returns the current word's range, if found. */
  update(read: readonly TokenStretch[], current: number | undefined): Range | undefined {
    this.read.clear();
    for (const stretch of read) {
      const range = rangeFor(this.index, this.spans, stretch.from, stretch.to);
      if (range) this.read.add(range);
    }
    this.current.clear();
    const range = current === undefined ? undefined : rangeFor(this.index, this.spans, current, current);
    if (range) this.current.add(range);
    return range;
  }

  dispose(): void {
    CSS.highlights.delete(READ);
    CSS.highlights.delete(CURRENT);
    this.style.remove();
  }
}
