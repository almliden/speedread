/**
 * The reader's page: markup, rendering of RenderMessages and key handling.
 * Used by the VS Code reader panel (reader.ts) and the browser overlay
 * (src/browser/overlay.ts). Touches the DOM only when its functions are called.
 */
import type { ReaderCommand, ReaderStyle, RenderMessage } from './protocol';

/** The reader's elements. Styled by reader.css. */
export const readerMarkup = /* html */ `
  <main class="stage">
    <div class="section" id="section"></div>
    <div class="frame" id="frame">
      <div class="tick top"></div>
      <div class="word" id="word">
        <span class="before" id="before"></span><span class="orp" id="orp"></span><span class="after" id="after"></span>
      </div>
      <div class="message" id="message"></div>
      <div class="tick bottom"></div>
    </div>
    <footer class="footer">
      <div class="progress"><div class="bar" id="bar"></div></div>
      <div class="info">
        <span id="status"></span>
        <span class="keys">Space play/pause · ←→ word · ⇧←→ sentence · PgUp/PgDn paragraph · ↑↓ speed · Esc stop</span>
      </div>
    </footer>
  </main>`;

/**
 * Returns a function that renders a message into the reader markup inside
 * `root`. `styleTarget` gets the --sr-* CSS variables from the settings.
 */
export function createRenderer(root: ParentNode, styleTarget: HTMLElement): (m: RenderMessage) => void {
  const el = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!;
  const word = el('word');
  const before = el('before');
  const orp = el('orp');
  const after = el('after');
  const message = el('message');
  const bar = el('bar');
  const status = el('status');
  const section = el('section');
  const frame = el('frame');

  return (m) => {
    applyStyle(styleTarget, m.style);

    before.textContent = m.word?.before ?? '';
    orp.textContent = m.word?.orp ?? '';
    after.textContent = m.word?.after ?? '';
    word.dataset.emphasis = m.emphasis ?? '';
    word.dataset.heading = m.heading ? 'true' : '';
    section.textContent = m.section ?? '';
    word.hidden = !m.word;
    frame.dataset.empty = m.word ? 'false' : 'true';

    message.textContent = m.message ?? '';
    message.hidden = !m.message;

    bar.style.width = `${Math.round((m.progress ?? 0) * 100)}%`;
    // e.g. "▶ 300 wpm · 3:12 left" or "❚❚ Paused · 300 wpm · 3:12 left · selection"
    const parts = [
      m.state === 'paused' ? '❚❚ Paused' : '',
      m.wpm ? `${m.wpm} wpm` : '',
      m.timeLeft && m.state !== 'finished' ? `${m.timeLeft} left` : '',
      m.selection ? 'selection' : '',
    ].filter(Boolean);
    status.textContent = m.wpm ? (m.state === 'playing' ? '▶ ' : '') + parts.join(' · ') : '';
  };
}

/** Settings become CSS variables, used in reader.css. Empty values fall back to the theme. */
function applyStyle(target: HTMLElement, style: ReaderStyle): void {
  const css = target.style;
  const set = (name: string, value: string) => (value ? css.setProperty(name, value) : css.removeProperty(name));
  set('--sr-font-family', style.fontFamily);
  set('--sr-font-size', style.fontSize > 0 ? `${style.fontSize}px` : '');
  set('--sr-focus-color', style.focusColor);
}

/** Key (with "Shift+" prefix when Shift is held) → command. */
const keys: Record<string, ReaderCommand> = {
  ' ': 'toggle',
  ArrowUp: 'faster',
  ArrowDown: 'slower',
  ArrowLeft: 'stepBack',
  ArrowRight: 'stepForward',
  'Shift+ArrowLeft': 'previousSentence',
  'Shift+ArrowRight': 'nextSentence',
  PageUp: 'previousParagraph',
  PageDown: 'nextParagraph',
  Escape: 'stop',
};

/** The reader command for a key press, if it is one of the reader's keys. */
export function commandForKey(event: KeyboardEvent): ReaderCommand | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  return keys[(event.shiftKey ? 'Shift+' : '') + event.key];
}
