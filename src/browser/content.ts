/**
 * Injected into the page when the user starts SpeedRead (toolbar button,
 * shortcut or context menu). Owns the current session and the overlay,
 * like src/vscode/controller.ts does in VS Code.
 */
import {
  isParagraphStart,
  isSentenceStart,
  nextStart,
  previousStart,
  stepIndex,
} from '../core/player/navigation';
import type { PlayerState } from '../core/player/player';
import { splitAtOrp } from '../core/display/orp';
import { formatDuration } from '../core/timing/remaining';
import type { ReaderCommand, RenderMessage } from '../webview/protocol';
import { extractPage, extractSelection, plainTextToMarkdown } from './extract';
import { PageHighlighter } from './highlighter';
import { isReadMessage, type ReadMessage } from './messages';
import { Overlay } from './overlay';
import { clearPosition, getBoxPosition, getPosition, saveBoxPosition, savePosition } from './positions';
import { BrowserSession, type JumpTarget } from './session';
import { loadSettings, mergeSettings, saveValues, SETTINGS_KEY, type DisplaySettings } from './settings';

/** Below this share of words found on the page, marking is left off rather than shown patchily. */
const MIN_COVERAGE = 0.5;

class Controller {
  private session?: BrowserSession;
  private overlay?: Overlay;
  private highlighter?: PageHighlighter;
  private display?: DisplaySettings;
  private wpmStep = 25;
  /** Set while a session is being prepared, so a second trigger doesn't start another. */
  private starting = false;

  constructor() {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync' || !changes[SETTINGS_KEY] || !this.overlay) return;
      // Look settings apply immediately; reading settings on the next start.
      this.display = mergeSettings(changes[SETTINGS_KEY].newValue).display;
      this.overlay.setTheme(this.display.theme);
      this.highlighter?.setStyle(this.display);
      this.render();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.session?.state === 'playing') this.session.pause();
    });
  }

  async handle(message: ReadMessage): Promise<void> {
    const state = this.session?.state;
    if (message.action === 'toggle' && this.overlay) {
      if (state === 'playing') return this.session!.pause();
      if (state === 'paused') return this.session!.resume();
      if (state === 'finished') return this.session!.start(0);
      return; // asking a question, or showing a message
    }
    if (this.starting) return;
    this.starting = true;
    try {
      await this.start(message);
    } finally {
      this.starting = false;
    }
  }

  private async start(message: ReadMessage): Promise<void> {
    // Read the selection before the overlay takes focus (which can clear it).
    const pageSelection = window.getSelection();
    let selection = message.action === 'page' ? '' : extractSelection(pageSelection);
    // Where the selected text starts on the page, so read words can be marked there.
    let selectionStart: { node: Node; offset: number } | undefined;
    if (selection && pageSelection && pageSelection.rangeCount > 0) {
      const range = pageSelection.getRangeAt(0);
      if (range.cloneContents().textContent?.trim()) {
        selectionStart = { node: range.startContainer, offset: range.startOffset };
        // The browser's own selection colour would hide the marking.
        pageSelection.removeAllRanges();
      }
    }
    if (!selection && message.action === 'selection' && message.selectionText) {
      selection = plainTextToMarkdown(message.selectionText);
    }
    this.stop();

    const [{ reading, display }, box] = await Promise.all([loadSettings(), getBoxPosition()]);
    this.display = display;
    this.wpmStep = reading.wpmStep;
    this.overlay = new Overlay((command) => this.command(command), box, (position) => void saveBoxPosition(position));
    this.overlay.setTheme(display.theme);

    const isSelection = selection !== '';
    const markdown = isSelection ? selection : extractPage(document);
    const session = new BrowserSession(markdown, reading, isSelection);
    if (session.tokens.length === 0) {
      session.dispose();
      this.overlay.show({ type: 'render', state: 'none', style: display, message: 'SpeedRead found no text to read here.' });
      return;
    }

    let offset = 0;
    const saved = isSelection ? undefined : await getPosition(location.href);
    if (saved && saved.offset > 0) {
      this.overlay.show({ type: 'render', state: 'none', style: display });
      const choice = await this.overlay.ask(
        `Continue where you left off (${Math.round(saved.progress * 100)}%)?`,
        [
          { id: 'continue', label: 'Continue', primary: true },
          { id: 'top', label: 'From the top' },
        ],
        'cancel',
      );
      if (choice === 'cancel' || !this.overlay) {
        session.dispose();
        return this.stop();
      }
      if (choice === 'continue') offset = saved.offset;
    }
    // A selection that isn't page content (e.g. in a text field) can't be marked.
    if (!isSelection || selectionStart) this.highlight(session, markdown, selectionStart);
    this.bind(session);
    session.start(offset);
  }

  private highlight(session: BrowserSession, markdown: string, startAt?: { node: Node; offset: number }): void {
    try {
      const highlighter = new PageHighlighter(session.tokens, markdown, startAt);
      if (highlighter.coverage < MIN_COVERAGE) return highlighter.dispose();
      highlighter.setStyle(this.display!);
      this.highlighter = highlighter;
    } catch {
      // No Custom Highlight API (older browser): read without marking.
    }
  }

  private bind(session: BrowserSession): void {
    this.session = session;
    let lastState: PlayerState | undefined;
    session.onUpdate.on(() => {
      this.render();
      this.updateHighlight(session);
      // Save the position when reading pauses or finishes, and at each paragraph end.
      const stateChanged = session.state !== lastState;
      lastState = session.state;
      if ((stateChanged && session.state !== 'playing') || session.current?.endsParagraph) {
        this.savePosition(session);
      }
    });
  }

  private command(command: ReaderCommand): void {
    if (command === 'stop') return this.stop();
    const session = this.session;
    if (!session) return;
    const jump = (target: JumpTarget) => session.jump(target);
    switch (command) {
      case 'toggle':
        if (session.state === 'playing') session.pause();
        else if (session.state === 'paused') session.resume();
        else session.start(0);
        return;
      case 'faster':
      case 'slower':
        session.setWpm(session.wpm + (command === 'faster' ? 1 : -1) * this.wpmStep);
        void saveValues({ wpm: session.wpm });
        return;
      case 'stepBack':
        return jump((tokens, i) => stepIndex(tokens, i, -1));
      case 'stepForward':
        return jump((tokens, i) => stepIndex(tokens, i, +1));
      case 'previousSentence':
        return jump((tokens, i) => previousStart(tokens, i, isSentenceStart));
      case 'nextSentence':
        return jump((tokens, i) => nextStart(tokens, i, isSentenceStart));
      case 'previousParagraph':
        return jump((tokens, i) => previousStart(tokens, i, isParagraphStart));
      case 'nextParagraph':
        return jump((tokens, i) => nextStart(tokens, i, isParagraphStart));
    }
  }

  private stop(): void {
    if (this.session) this.savePosition(this.session);
    this.session?.dispose();
    this.session = undefined;
    this.highlighter?.dispose();
    this.highlighter = undefined;
    this.overlay?.dispose();
    this.overlay = undefined;
  }

  private updateHighlight(session: BrowserSession): void {
    const highlighter = this.highlighter;
    if (!highlighter || !this.display?.highlightRead) return;
    const active = session.state === 'playing' || session.state === 'paused';
    const current = highlighter.update(session.readStretches, active ? session.index : undefined);
    if (current && session.state === 'playing' && this.display.followScroll) scrollIntoViewIfNeeded(current);
  }

  private savePosition(session: BrowserSession): void {
    // A selection is a one-off read; it doesn't move your place on the page.
    if (session.isSelection || session.state === 'idle') return;
    if (session.state === 'finished') void clearPosition(location.href);
    else if (session.current) void savePosition(location.href, session.current.start, session.progress);
  }

  private render(): void {
    if (this.overlay && this.display) this.overlay.show(this.viewModel(this.display));
  }

  private viewModel(display: DisplaySettings): RenderMessage {
    const session = this.session;
    if (!session || session.state === 'idle') return { type: 'render', state: 'none', style: display };
    const base = {
      type: 'render',
      state: session.state,
      style: display,
      wpm: session.wpm,
      progress: session.progress,
      timeLeft: formatDuration(session.timeLeftMs),
      selection: session.isSelection,
    } as const;
    if (session.state === 'finished') {
      return { ...base, message: 'Done. Press Space to read again, or Esc to close.' };
    }
    const token = session.current;
    if (!token) return base;
    return {
      ...base,
      word: splitAtOrp(token.text),
      emphasis: token.emphasis,
      heading: token.block === 'heading',
      section: display.showSection ? token.section : undefined,
    };
  }
}

/** Scrolls the page (and any scrolling container) so the word is visible, when it isn't. */
function scrollIntoViewIfNeeded(range: Range): void {
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return; // hidden text
  const margin = 40;
  if (rect.top >= margin && rect.bottom <= window.innerHeight - margin) return;
  range.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// The script is injected again each time SpeedRead is started; set up only once per page.
const global = globalThis as { __speedread?: Controller };
if (!global.__speedread) {
  const controller = (global.__speedread = new Controller());
  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (isReadMessage(message)) void controller.handle(message);
  });
}
