/**
 * The reader shown on top of a web page. Lives in a shadow root, so the
 * page's styles don't affect it, and captures the reader's keys while open.
 * The page stays visible and usable around it; the box can be dragged.
 */
import readerCss from '../webview/reader.css';
import type { ReaderCommand, RenderMessage } from '../webview/protocol';
import { commandForKey, createRenderer, readerMarkup } from '../webview/readerView';
import overlayCss from './overlay.css';
import type { BoxPosition } from './positions';
import type { Theme } from './settings';

export interface PromptButton<T extends string> {
  id: T;
  label: string;
  primary?: boolean;
}

/** Pointer movement (px) before a press on the box counts as a drag instead of a click. */
const DRAG_THRESHOLD = 4;
/** Space kept between the box and the window edges. */
const MARGIN = 8;

export class Overlay {
  private readonly host: HTMLElement;
  private readonly card: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly render: (m: RenderMessage) => void;
  private readonly darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  private theme: Theme = 'auto';
  /** Resolves the open prompt with its cancel value, e.g. when Esc is pressed. */
  private cancelPrompt?: () => void;
  private readonly previousFocus = document.activeElement as HTMLElement | null;
  /** Where the box is (top-left corner, px), once placed. */
  private position?: BoxPosition;
  /** True right after a drag, so the click that ends it doesn't play/pause. */
  private dragged = false;

  constructor(
    private readonly onCommand: (command: ReaderCommand) => void,
    /** Where the user last put the box; centred near the bottom when not given. */
    initialPosition?: BoxPosition,
    /** Called when the user has moved the box. */
    private readonly onMoved?: (position: BoxPosition) => void,
  ) {
    this.host = document.createElement('speedread-overlay');
    const shadow = this.host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${readerCss}\n${overlayCss}</style>
      <div class="card" tabindex="-1" role="dialog" aria-label="SpeedRead" title="Drag to move">
        <button class="close" title="Stop (Esc)" aria-label="Stop">×</button>
        ${readerMarkup}
        <div class="prompt" hidden></div>
      </div>`;
    this.card = shadow.querySelector('.card')!;
    this.prompt = shadow.querySelector('.prompt')!;
    this.render = createRenderer(shadow, this.card);

    shadow.querySelector('.close')!.addEventListener('click', () => this.onCommand('stop'));
    shadow.querySelector('.frame')!.addEventListener('click', () => {
      if (!this.dragged) this.onCommand('toggle');
    });
    this.card.addEventListener('pointerdown', this.startDrag);

    window.addEventListener('keydown', this.handleKey, true);
    window.addEventListener('resize', this.keepInView);
    this.darkQuery.addEventListener('change', this.applyTheme);
    document.documentElement.appendChild(this.host);
    this.moveTo(initialPosition ?? this.defaultPosition());
    this.card.focus({ preventScroll: true });
  }

  show(message: RenderMessage): void {
    this.render(message);
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.applyTheme();
  }

  /** Asks a question in the reader. Resolves with the chosen button, or `cancel` on Esc. */
  ask<T extends string>(question: string, buttons: PromptButton<T>[], cancel: T): Promise<T> {
    return new Promise((resolve) => {
      const done = (choice: T) => {
        this.prompt.hidden = true;
        this.prompt.replaceChildren();
        this.cancelPrompt = undefined;
        this.card.focus({ preventScroll: true });
        resolve(choice);
      };
      const text = document.createElement('div');
      text.textContent = question;
      const row = document.createElement('div');
      row.className = 'buttons';
      for (const button of buttons) {
        const el = document.createElement('button');
        el.textContent = button.label;
        if (button.primary) el.className = 'primary';
        el.addEventListener('click', () => done(button.id));
        row.appendChild(el);
      }
      this.prompt.replaceChildren(text, row);
      this.prompt.hidden = false;
      this.cancelPrompt = () => done(cancel);
      (row.querySelector('.primary') as HTMLElement | null)?.focus();
    });
  }

  dispose(): void {
    this.cancelPrompt?.();
    window.removeEventListener('keydown', this.handleKey, true);
    window.removeEventListener('resize', this.keepInView);
    this.darkQuery.removeEventListener('change', this.applyTheme);
    this.host.remove();
    this.previousFocus?.focus?.({ preventScroll: true });
  }

  private readonly applyTheme = (): void => {
    const dark = this.theme === 'dark' || (this.theme === 'auto' && this.darkQuery.matches);
    this.host.dataset.theme = dark ? 'dark' : 'light';
  };

  // ── Moving the box ─────────────────────────────────────────────────

  private defaultPosition(): BoxPosition {
    const { width, height } = this.card.getBoundingClientRect();
    return { left: (window.innerWidth - width) / 2, top: window.innerHeight - height - 24 };
  }

  /** Places the box, kept fully inside the window. */
  private moveTo(position: BoxPosition): void {
    const { width, height } = this.card.getBoundingClientRect();
    const clamp = (value: number, max: number) => Math.max(MARGIN, Math.min(value, max - MARGIN));
    this.position = {
      left: Math.round(clamp(position.left, window.innerWidth - width)),
      top: Math.round(clamp(position.top, window.innerHeight - height)),
    };
    this.card.style.left = `${this.position.left}px`;
    this.card.style.top = `${this.position.top}px`;
  }

  private readonly keepInView = (): void => {
    if (this.position) this.moveTo(this.position);
  };

  private readonly startDrag = (down: PointerEvent): void => {
    if (down.button !== 0 || (down.target as Element).closest('button')) return;
    const origin = this.position ?? this.defaultPosition();
    let moving = false;
    this.dragged = false;

    const move = (event: PointerEvent) => {
      const dx = event.clientX - down.clientX;
      const dy = event.clientY - down.clientY;
      if (!moving && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (!moving) {
        moving = true;
        this.card.setPointerCapture(down.pointerId);
        this.card.classList.add('dragging');
      }
      this.moveTo({ left: origin.left + dx, top: origin.top + dy });
    };
    const end = () => {
      this.card.removeEventListener('pointermove', move);
      this.card.removeEventListener('pointerup', end);
      this.card.removeEventListener('pointercancel', end);
      if (!moving) return;
      this.card.classList.remove('dragging');
      // The click that follows the release shouldn't play/pause.
      this.dragged = true;
      setTimeout(() => (this.dragged = false));
      if (this.position) this.onMoved?.(this.position);
    };
    this.card.addEventListener('pointermove', move);
    this.card.addEventListener('pointerup', end);
    this.card.addEventListener('pointercancel', end);
  };

  /** Captures the reader's keys before the page sees them. */
  private readonly handleKey = (event: KeyboardEvent): void => {
    // Typing in the page (a search field, a comment box) isn't for the reader.
    if (isEditable(event.composedPath()[0])) return;
    // Plain keys don't reach the page's own shortcuts while the reader is open.
    // Shortcuts with Ctrl/Alt/⌘ (copy, browser shortcuts) still do.
    const plain = !(event.ctrlKey || event.metaKey || event.altKey);
    if (this.cancelPrompt) {
      // While asking, Enter/Space press the focused button; Esc cancels.
      if (plain) event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        this.cancelPrompt();
      }
      return;
    }
    const command = commandForKey(event);
    if (plain) event.stopImmediatePropagation();
    if (!command) return;
    event.preventDefault();
    this.onCommand(command);
  };
}

function isEditable(target: EventTarget | undefined): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range'].includes(target.type);
}
