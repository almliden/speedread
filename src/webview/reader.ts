/**
 * Runs inside the reader panel. Renders RenderMessages from the extension
 * and sends key presses back as commands.
 */
import type { ReaderCommand, ReaderStyle, RenderMessage, WebviewMessage } from './protocol';

declare function acquireVsCodeApi(): { postMessage(message: WebviewMessage): void };
const vscode = acquireVsCodeApi();

const el = (id: string) => document.getElementById(id)!;
const word = el('word');
const before = el('before');
const orp = el('orp');
const after = el('after');
const message = el('message');
const bar = el('bar');
const status = el('status');
const section = el('section');
const frame = el('frame');

window.addEventListener('message', (event: MessageEvent<RenderMessage>) => {
  const m = event.data;
  if (m.type !== 'render') return;
  applyStyle(m.style);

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
});

/** Key (with "Shift+" prefix when Shift is held) → command. */
/** Settings become CSS variables, used in reader.css. Empty values fall back to the theme. */
function applyStyle(style: ReaderStyle): void {
  const root = document.documentElement.style;
  const set = (name: string, value: string) => (value ? root.setProperty(name, value) : root.removeProperty(name));
  set('--sr-font-family', style.fontFamily);
  set('--sr-font-size', style.fontSize > 0 ? `${style.fontSize}px` : '');
  set('--sr-focus-color', style.focusColor);
}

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

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const command = keys[(event.shiftKey ? 'Shift+' : '') + event.key];
  if (!command) return;
  event.preventDefault();
  vscode.postMessage({ type: 'command', command });
});

vscode.postMessage({ type: 'ready' });
