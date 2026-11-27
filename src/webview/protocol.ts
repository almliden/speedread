/**
 * Messages between the extension and the reader panel's webview.
 * Types only: imported by both sides.
 */
import type { PlayerState } from '../core/player/player';

/** Look of the panel, from the settings. Empty values mean "use the theme". */
export interface ReaderStyle {
  fontFamily: string;
  /** Font size of the word, in pixels. */
  fontSize: number;
  /** CSS colour of the ORP letter. */
  focusColor: string;
}

/** Extension → webview: everything the panel shows. Sent on every change. */
export interface RenderMessage {
  type: 'render';
  state: PlayerState | 'none';
  style: ReaderStyle;
  /** The current word, split around its ORP letter. */
  word?: { before: string; orp: string; after: string };
  emphasis?: 'bold' | 'italic' | 'code';
  /** True when the word is part of a heading. */
  heading?: boolean;
  /** The heading of the section being read, shown above the word. */
  section?: string;
  wpm?: number;
  /** 0–1 */
  progress?: number;
  /** Time left to read, formatted, e.g. "3:12". */
  timeLeft?: string;
  /** True when reading only a selection. */
  selection?: boolean;
  /** A short message shown instead of a word, e.g. when finished. */
  message?: string;
}

/** Commands the panel can send. Each name matches a SessionController method. */
export type ReaderCommand =
  | 'toggle'
  | 'faster'
  | 'slower'
  | 'stop'
  | 'stepBack'
  | 'stepForward'
  | 'previousSentence'
  | 'nextSentence'
  | 'previousParagraph'
  | 'nextParagraph';

/** Webview → extension. */
export type WebviewMessage = { type: 'ready' } | { type: 'command'; command: ReaderCommand };
