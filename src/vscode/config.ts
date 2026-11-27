import * as vscode from 'vscode';
import { clampWpm, defaultSettings, type Settings } from '../core/settings';
import { defaultReadOptions } from '../core/tokenizer/elementRules';

/** Reads the `speedread.*` settings into the core's plain Settings object. */
export function readSettings(): Settings {
  const config = vscode.workspace.getConfiguration('speedread');
  const get = <K extends keyof Settings>(key: K): Settings[K] => config.get(key, defaultSettings[key]);
  return {
    wpm: clampWpm(get('wpm')),
    wpmStep: get('wpmStep'),
    rampUpWords: get('rampUpWords'),
    rampUpStartFactor: get('rampUpStartFactor'),
    paragraphPause: get('paragraphPause'),
    sentencePause: get('sentencePause'),
    clausePause: get('clausePause'),
    wordLengthFactor: get('wordLengthFactor'),
    rewindWords: get('rewindWords'),
    maxWordLength: get('maxWordLength'),
    headingPause: get('headingPause'),
    abbreviations: get('abbreviations'),
    wordsPerFlash: Math.max(1, Math.round(get('wordsPerFlash'))),
    listItemPause: get('listItemPause'),
    read: {
      codeBlocks: config.get('read.codeBlocks', defaultReadOptions.codeBlocks),
      tables: config.get('read.tables', defaultReadOptions.tables),
      inlineCode: config.get('read.inlineCode', defaultReadOptions.inlineCode),
      imageAltText: config.get('read.imageAltText', defaultReadOptions.imageAltText),
    },
  };
}

/** Remembers the reading speed for next time (user settings). */
export function saveWpm(wpm: number): Thenable<void> {
  return vscode.workspace
    .getConfiguration('speedread')
    .update('wpm', wpm, vscode.ConfigurationTarget.Global);
}
