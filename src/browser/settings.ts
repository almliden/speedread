/**
 * Settings for the browser extension, kept in chrome.storage.sync so they
 * follow the user's browser profile. Missing or invalid values use the defaults.
 */
import { clampWpm, defaultSettings, type Settings } from '../core/settings';
import type { ReaderStyle } from '../webview/protocol';

export type Theme = 'auto' | 'light' | 'dark';

/** How the reader looks. Applied immediately when changed. */
export interface DisplaySettings extends ReaderStyle {
  showSection: boolean;
  theme: Theme;
  /** Mark read text on the page. */
  highlightRead: boolean;
  /** CSS colours of read text on the page. Empty = the defaults in highlighter.ts. */
  readBackground: string;
  readColor: string;
  /** Scroll the page so the word being read stays visible. */
  followScroll: boolean;
}

export interface BrowserSettings {
  reading: Settings;
  display: DisplaySettings;
}

export const defaultDisplay: DisplaySettings = {
  fontFamily: '',
  fontSize: 48,
  focusColor: '',
  showSection: true,
  theme: 'auto',
  highlightRead: true,
  readBackground: '',
  readColor: '',
  followScroll: true,
};

/** Default colours of read text on the page: dark blue on light blue (about 12:1 contrast). */
export const defaultReadBackground = '#cfe0ff';
export const defaultReadColor = '#0b1f4d';

/** Key in chrome.storage.sync. The value is a flat object of setting name → value. */
export const SETTINGS_KEY = 'settings';

/** Stored values (flat, as edited on the options page) merged over the defaults. */
export function mergeSettings(stored: unknown): BrowserSettings {
  const values = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  const pick = <T>(key: string, fallback: T): T => {
    const value = values[key];
    if (typeof fallback === 'number') {
      return (typeof value === 'number' && Number.isFinite(value) ? value : fallback) as T;
    }
    if (Array.isArray(fallback)) {
      return (Array.isArray(value) ? value.filter((v) => typeof v === 'string') : fallback) as T;
    }
    return (typeof value === typeof fallback ? value : fallback) as T;
  };
  const d = defaultSettings;
  const theme = pick<string>('theme', defaultDisplay.theme);
  return {
    reading: {
      wpm: clampWpm(pick('wpm', d.wpm)),
      wpmStep: Math.max(1, pick('wpmStep', d.wpmStep)),
      rampUpWords: Math.max(0, pick('rampUpWords', d.rampUpWords)),
      rampUpStartFactor: Math.min(1, Math.max(0.1, pick('rampUpStartFactor', d.rampUpStartFactor))),
      paragraphPause: Math.max(1, pick('paragraphPause', d.paragraphPause)),
      headingPause: Math.max(1, pick('headingPause', d.headingPause)),
      listItemPause: Math.max(1, pick('listItemPause', d.listItemPause)),
      sentencePause: Math.max(1, pick('sentencePause', d.sentencePause)),
      clausePause: Math.max(1, pick('clausePause', d.clausePause)),
      wordLengthFactor: Math.max(0, pick('wordLengthFactor', d.wordLengthFactor)),
      rewindWords: Math.max(0, pick('rewindWords', d.rewindWords)),
      maxWordLength: Math.max(6, pick('maxWordLength', d.maxWordLength)),
      wordsPerFlash: Math.min(5, Math.max(1, Math.round(pick('wordsPerFlash', d.wordsPerFlash)))),
      abbreviations: pick('abbreviations', d.abbreviations),
      read: {
        codeBlocks: pick('read.codeBlocks', d.read.codeBlocks),
        tables: pick('read.tables', d.read.tables),
        inlineCode: pick('read.inlineCode', d.read.inlineCode),
        imageAltText: pick('read.imageAltText', d.read.imageAltText),
      },
    },
    display: {
      fontFamily: pick('fontFamily', defaultDisplay.fontFamily),
      fontSize: Math.min(160, Math.max(16, pick('fontSize', defaultDisplay.fontSize))),
      focusColor: pick('focusColor', defaultDisplay.focusColor),
      showSection: pick('showSection', defaultDisplay.showSection),
      theme: theme === 'light' || theme === 'dark' ? theme : 'auto',
      highlightRead: pick('highlightRead', defaultDisplay.highlightRead),
      readBackground: pick('readBackground', defaultDisplay.readBackground),
      readColor: pick('readColor', defaultDisplay.readColor),
      followScroll: pick('followScroll', defaultDisplay.followScroll),
    },
  };
}

export async function loadStoredValues(): Promise<Record<string, unknown>> {
  const result = await chrome.storage.sync.get(SETTINGS_KEY);
  return (result[SETTINGS_KEY] as Record<string, unknown> | undefined) ?? {};
}

export async function loadSettings(): Promise<BrowserSettings> {
  return mergeSettings(await loadStoredValues());
}

/** Saves some settings, keeping the others. */
export async function saveValues(values: Record<string, unknown>): Promise<void> {
  const current = await loadStoredValues();
  await chrome.storage.sync.set({ [SETTINGS_KEY]: { ...current, ...values } });
}
