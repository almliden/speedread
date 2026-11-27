/**
 * End-to-end check of the VS Code layer against the fake VS Code API:
 * commands → controller → session → views.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionController } from '../../src/vscode/controller';
import { PositionStore } from '../../src/vscode/positionStore';
import { FollowScroll } from '../../src/vscode/views/followScroll';
import { Highlighter } from '../../src/vscode/views/highlighter';
import { ReaderPanel } from '../../src/vscode/views/readerPanel';
import { StatusBar } from '../../src/vscode/views/statusBar';
import { fake, FakeDocument, FakeEditor, FakeMemento, Range, selection, Uri, window } from './fakeVscode';

function setup(
  text: string,
  cursor = 0,
  config: Record<string, unknown> = {},
  memento = new FakeMemento(),
  path = '/notes.md',
) {
  fake.reset();
  // 600 wpm = 100 ms per word; no ramp-up or rewind, to keep the timing easy to follow.
  fake.config = { wpm: 600, rampUpWords: 0, paragraphPause: 2, rewindWords: 0, ...config };
  const doc = new FakeDocument(text, 'markdown', Uri.file(path));
  const editor = new FakeEditor(doc, cursor);
  window.activeTextEditor = editor;
  window.visibleTextEditors = [editor];

  let controller: SessionController;
  const reader = new ReaderPanel(Uri.file('/ext') as any, (c) => controller[c](), () => controller.stop());
  const highlighter = new Highlighter();
  const statusBar = new StatusBar();
  controller = new SessionController([reader, highlighter, statusBar, new FollowScroll()], new PositionStore(memento as any));

  const shownWord = () => {
    const w = fake.panels[0].last.word;
    return w ? w.before + w.orp + w.after : undefined;
  };
  const highlighted = () => {
    const ranges = [...editor.decorations.values()][0] ?? [];
    return ranges.map((r) => doc.text.slice(r.start.offset, r.end.offset));
  };
  return { doc, editor, controller, shownWord, highlighted, memento, status: () => fake.statusBarItems[0] };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('reading session in VS Code', () => {
  it('starts from the cursor, shows words, highlights what was read', () => {
    const { controller, shownWord, highlighted, status } = setup('# Intro\n\nOne two three.', 9);
    controller.toggle();

    expect(fake.panels).toHaveLength(1);
    expect(shownWord()).toBe('One');
    expect(fake.context['speedread.active']).toBe(true);
    expect(fake.context['speedread.playing']).toBe(true);

    vi.advanceTimersByTime(150);
    expect(shownWord()).toBe('two');
    expect(highlighted()).toEqual(['One two']);
    // Word 3 of 4, counting "Intro". Left: "three." at 100 ms × paragraph pause 2.
    expect(status().text).toBe('$(debug-pause) 600 wpm · 75% · 0:00 left');
    expect(fake.panels[0].last.timeLeft).toBe('0:00');
  });

  it('pauses, resumes, and finishes', () => {
    const { controller, shownWord, status } = setup('alpha beta gamma');
    controller.toggle();
    controller.toggle(); // pause
    vi.advanceTimersByTime(1000);
    expect(shownWord()).toBe('alpha');
    expect(status().text.startsWith('$(play)')).toBe(true);

    controller.toggle(); // resume
    vi.advanceTimersByTime(1000);
    expect(fake.panels[0].last.state).toBe('finished');
    expect(fake.panels[0].last.message).toMatch(/Done/);
  });

  it('pauses longer at the end of a paragraph', () => {
    const { controller, shownWord } = setup('end.\n\nnext');
    controller.toggle();
    vi.advanceTimersByTime(150);
    expect(shownWord()).toBe('end.'); // 200 ms with paragraphPause 2
    vi.advanceTimersByTime(100);
    expect(shownWord()).toBe('next');
  });

  it('continues from where the cursor was moved while paused', () => {
    const { controller, editor, shownWord, highlighted } = setup('one two three four five');
    controller.toggle();
    controller.toggle(); // pause
    fake.moveCursor(editor, 15); // inside "four"
    controller.toggle(); // resume
    expect(shownWord()).toBe('four');
    expect(highlighted()).toEqual(['one', 'four']); // "one" was read before the jump
  });

  it('pauses on edit and keeps its place after re-reading the document', () => {
    const { controller, doc, shownWord, highlighted } = setup('one two three four');
    controller.toggle();
    vi.advanceTimersByTime(250); // on "three"
    expect(shownWord()).toBe('three');

    fake.edit(doc, 0, 0, 'zero '); // insert before the current word
    expect(fake.panels[0].last.state).toBe('paused');

    controller.toggle(); // resume
    expect(shownWord()).toBe('three');
    expect(highlighted()).toEqual(['one two three']);
  });

  it('changes speed and remembers it', () => {
    const { controller, status } = setup('a b c');
    controller.toggle();
    controller.faster();
    expect(status().text).toContain('625 wpm');
    expect(fake.config.wpm).toBe(625);
    controller.slower();
    controller.slower();
    expect(fake.config.wpm).toBe(575);
  });

  it('responds to keys pressed in the reader panel', () => {
    const { controller } = setup('a b c');
    controller.toggle();
    fake.panels[0].send({ type: 'command', command: 'toggle' });
    expect(fake.context['speedread.playing']).toBe(false);
    fake.panels[0].send({ type: 'command', command: 'stop' });
    expect(fake.context['speedread.active']).toBe(false);
  });

  it('stop clears the highlight; closing the panel stops reading', async () => {
    const { controller, highlighted } = setup('a b c');
    controller.toggle();
    vi.advanceTimersByTime(150);
    controller.stop();
    expect(highlighted()).toEqual([]);

    await controller.toggle(); // offers to continue (dismissed), starts from the top
    fake.panels[0].dispose();
    expect(fake.context['speedread.active']).toBe(false);
    // Starting again opens a new panel.
    await controller.toggle();
    expect(fake.panels).toHaveLength(2);
  });

  it('a finished session starts again from the cursor', () => {
    const { controller, shownWord } = setup('a b');
    controller.toggle();
    vi.advanceTimersByTime(1000);
    controller.toggle();
    expect(shownWord()).toBe('a');
    expect(fake.panels[0].last.state).toBe('playing');
  });

  it('steps back a few words on resume, but not into the previous paragraph', () => {
    const { controller, shownWord } = setup('Para one.\n\nalpha beta gamma delta epsilon', 0, { rewindWords: 2 });
    controller.toggle();
    vi.advanceTimersByTime(100 + 200 + 100 * 4 + 50); // "Para", "one." (200 ms), 4 words → on "epsilon"
    expect(shownWord()).toBe('epsilon');
    controller.toggle(); // pause
    controller.toggle(); // resume
    expect(shownWord()).toBe('gamma');

    controller.startAtCursor(); // "Para"
    vi.advanceTimersByTime(450); // on "beta"
    controller.toggle();
    controller.toggle();
    expect(shownWord()).toBe('alpha'); // stops at the paragraph start
  });

  it('splits very long words', () => {
    const { controller, shownWord } = setup('internationalization', 0, { maxWordLength: 14 });
    controller.toggle();
    expect(shownWord()).toBe('internatio-');
  });
});

describe('navigation', () => {
  const text = 'One two. Three four five.\n\nSix seven. Eight nine.';
  //            0   1    2     3    4        5   6      7     8

  it('steps by word and jumps by sentence and paragraph, while paused', () => {
    const { controller, shownWord } = setup(text);
    controller.toggle();
    controller.toggle(); // pause on "One"

    controller.stepForward();
    expect(shownWord()).toBe('two.');
    controller.nextSentence();
    expect(shownWord()).toBe('Three');
    controller.nextParagraph();
    expect(shownWord()).toBe('Six');
    controller.stepBack();
    expect(shownWord()).toBe('five.');
    controller.previousSentence(); // to the start of this sentence
    expect(shownWord()).toBe('Three');
    controller.previousSentence(); // already at the start → the one before
    expect(shownWord()).toBe('One');
    expect(fake.panels[0].last.state).toBe('paused');
  });

  it('resumes from the word jumped to, without rewinding', () => {
    const { controller, shownWord } = setup(text, 0, { rewindWords: 3 });
    controller.toggle();
    controller.toggle();
    controller.nextParagraph();
    controller.nextSentence(); // "Eight"
    controller.toggle(); // resume
    expect(shownWord()).toBe('Eight');
  });

  it('keeps playing when jumping while playing', () => {
    const { controller, shownWord } = setup(text);
    controller.toggle();
    controller.nextParagraph();
    expect(shownWord()).toBe('Six');
    expect(fake.panels[0].last.state).toBe('playing');
    vi.advanceTimersByTime(150);
    expect(shownWord()).toBe('seven.');
  });

  it('can step back after finishing', () => {
    const { controller, shownWord } = setup('a b');
    controller.toggle();
    vi.advanceTimersByTime(1000);
    controller.stepBack();
    expect(shownWord()).toBe('a');
    expect(fake.panels[0].last.state).toBe('paused');
  });

  it('keeps every stretch that was read highlighted, but not skipped text', () => {
    const { controller, highlighted } = setup(text);
    controller.toggle();
    vi.advanceTimersByTime(150); // read "One two."
    controller.toggle(); // pause
    controller.nextParagraph(); // skip to "Six"
    expect(highlighted()).toEqual(['One two.', 'Six']);
    controller.previousParagraph(); // back to "One": still all marked
    expect(highlighted()).toEqual(['One two.', 'Six']);
    controller.stepForward();
    controller.stepForward(); // "Three": joins up with "One two."
    expect(highlighted()).toEqual(['One two. Three', 'Six']);
  });

  it('keeps the highlight when rewinding on resume', () => {
    const { controller, highlighted } = setup('a b c d e', 0, { rewindWords: 2 });
    controller.toggle();
    vi.advanceTimersByTime(350); // on "d"
    controller.toggle();
    controller.toggle(); // resume from "b"
    expect(highlighted()).toEqual(['a b c d']);
  });
});

describe('reading a selection', () => {
  it('reads only the selected words, with progress relative to the selection', () => {
    const { controller, editor, doc, shownWord, status } = setup('alpha beta gamma delta epsilon');
    editor.selection = selection(doc, 6, 16); // "beta gamma"
    controller.toggle();
    expect(shownWord()).toBe('beta');
    expect(status().text).toContain('50% (selection)');
    vi.advanceTimersByTime(1000);
    expect(fake.panels[0].last.state).toBe('finished');
    expect(fake.panels[0].last.selection).toBe(true);
  });

  it('includes words only partly selected', () => {
    const { controller, editor, doc, shownWord } = setup('alpha beta gamma');
    editor.selection = selection(doc, 8, 12); // "ta g"
    controller.toggle();
    expect(shownWord()).toBe('beta');
    vi.advanceTimersByTime(150);
    expect(shownWord()).toBe('gamma');
  });
});

describe('follow-scroll', () => {
  it('scrolls only when the current word is off-screen', () => {
    const { controller, editor, doc } = setup('one two three four');
    editor.visibleRanges = [new Range(doc.positionAt(0), doc.positionAt(8))]; // "one two "
    controller.toggle();
    vi.advanceTimersByTime(150); // "two": visible
    expect(editor.revealed).toHaveLength(0);
    vi.advanceTimersByTime(100); // "three": off-screen
    expect(editor.revealed.map((r) => doc.text.slice(r.start.offset, r.end.offset))).toEqual(['three']);
  });

  it('can be turned off', () => {
    const { controller, editor, doc } = setup('one two three', 0, { followScroll: false });
    editor.visibleRanges = [new Range(doc.positionAt(0), doc.positionAt(3))];
    controller.toggle();
    vi.advanceTimersByTime(1000);
    expect(editor.revealed).toHaveLength(0);
  });
});

describe('remembering the position', () => {
  const text = 'one two three four five six';

  it('saves on pause and offers to continue when starting from the top', async () => {
    const first = setup(text);
    await first.controller.toggle();
    vi.advanceTimersByTime(350); // on "four"
    await first.controller.toggle(); // pause → saved
    first.controller.stop();

    // Later: same file, cursor at the top.
    const second = setup(text, 0, {}, first.memento);
    fake.answer = 'Continue';
    await second.controller.toggle();
    expect(fake.messages[0]).toMatch(/continue where you left off \(67%\)/);
    expect(second.shownWord()).toBe('four');
  });

  it('starts from the top when the offer is declined or dismissed', async () => {
    const first = setup(text);
    await first.controller.toggle();
    vi.advanceTimersByTime(350);
    first.controller.stop(); // stop also saves

    const second = setup(text, 0, {}, first.memento);
    fake.answer = undefined; // dismissed
    await second.controller.toggle();
    expect(second.shownWord()).toBe('one');
  });

  it('does not ask when the cursor is placed somewhere else', async () => {
    const first = setup(text);
    await first.controller.toggle();
    vi.advanceTimersByTime(350);
    first.controller.stop();

    const second = setup(text, 8, {}, first.memento); // cursor on "three"
    await second.controller.toggle();
    expect(fake.messages).toEqual([]);
    expect(second.shownWord()).toBe('three');
  });

  it('has a command to continue, and forgets the position after finishing', async () => {
    const first = setup(text);
    await first.controller.toggle();
    vi.advanceTimersByTime(250); // "three"
    first.controller.stop();

    const second = setup(text, 0, {}, first.memento);
    second.controller.continueWhereLeftOff();
    expect(second.shownWord()).toBe('three');
    vi.advanceTimersByTime(5000); // finish
    second.controller.stop();

    const third = setup(text, 0, {}, first.memento);
    third.controller.continueWhereLeftOff();
    expect(fake.messages[0]).toMatch(/no saved position/);
  });

  it('does not save when reading a selection', async () => {
    const first = setup(text);
    first.editor.selection = selection(first.doc, 4, 13);
    await first.controller.toggle();
    vi.advanceTimersByTime(150);
    first.controller.stop();

    const second = setup(text, 0, {}, first.memento);
    second.controller.continueWhereLeftOff();
    expect(fake.messages[0]).toMatch(/no saved position/);
  });
});

describe('section heading', () => {
  const text = '# Intro\n\nHello there.\n\n## Usage\n\nRun it.';

  it('shows the current section and marks heading words', () => {
    const { controller } = setup(text, 0, { headingPause: 1 });
    controller.toggle();
    expect(fake.panels[0].last).toMatchObject({ section: 'Intro', heading: true });
    vi.advanceTimersByTime(150); // "Hello"
    expect(fake.panels[0].last).toMatchObject({ section: 'Intro', heading: false });
    controller.nextParagraph(); // "Usage"
    controller.nextParagraph(); // "Run"
    expect(fake.panels[0].last).toMatchObject({ section: 'Usage', heading: false });
  });

  it('can be turned off', () => {
    const { controller } = setup(text, 0, { showSection: false });
    controller.toggle();
    expect(fake.panels[0].last.section).toBeUndefined();
  });
});

describe('read settings', () => {
  it('reads code blocks when turned on', () => {
    const { controller, shownWord } = setup('```\ncode here\n```', 0, { 'read.codeBlocks': true });
    controller.toggle();
    expect(shownWord()).toBe('code');
    expect(fake.panels[0].last.emphasis).toBe('code');
  });
});

/** Lets pending promise callbacks (like the end-of-file handling) run. */
async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

describe('several words per flash', () => {
  it('shows groups, timed as the sum of their words', () => {
    const { controller, shownWord, highlighted } = setup('one two three four. five', 0, { wordsPerFlash: 2 });
    controller.toggle();
    expect(shownWord()).toBe('one two');
    vi.advanceTimersByTime(150);
    expect(shownWord()).toBe('one two'); // two words: 200 ms
    vi.advanceTimersByTime(100);
    expect(shownWord()).toBe('three four.');
    expect(highlighted()).toEqual(['one two three four.']);
  });
});

describe('end of file', () => {
  it('stays on "Done" by default', async () => {
    const { controller, highlighted } = setup('a b');
    controller.toggle();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(fake.panels[0].last.state).toBe('finished');
    expect(highlighted()).toEqual(['a b']);
  });

  it('can stop and clear the highlight', async () => {
    const { controller, highlighted } = setup('a b', 0, { atEnd: 'stop' });
    controller.toggle();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(fake.context['speedread.active']).toBe(false);
    expect(highlighted()).toEqual([]);
  });

  it('can continue with the next file in the folder', async () => {
    const { controller, shownWord } = setup('first file', 0, { atEnd: 'nextFile' }, undefined, '/docs/2-intro.md');
    fake.files = {
      '/docs/2-intro.md': 'first file',
      '/docs/10-usage.md': 'second file',
      '/docs/3-setup.md': 'setup file',
      '/docs/notes.txt': 'not markdown',
    };
    controller.toggle();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(fake.shown.map((d) => d.uri.path)).toEqual(['/docs/3-setup.md']); // 3 comes before 10
    expect(shownWord()).toBe('setup');
    expect(fake.panels).toHaveLength(1); // same panel
  });

  it('says so after the last file', async () => {
    const { controller } = setup('only file', 0, { atEnd: 'nextFile' }, undefined, '/docs/a.md');
    fake.files = { '/docs/a.md': 'only file' };
    controller.toggle();
    vi.advanceTimersByTime(1000);
    await settle();
    expect(fake.messages).toEqual(['SpeedRead: that was the last file in this folder.']);
    expect(fake.panels[0].last.state).toBe('finished');
  });
});

describe('reader style', () => {
  it('sends the font settings and updates them live', () => {
    const { controller } = setup('a b c', 0, { fontFamily: 'Georgia' });
    controller.toggle();
    expect(fake.panels[0].last.style).toEqual({ fontFamily: 'Georgia', fontSize: 48, focusColor: '' });
    fake.setConfig('fontSize', 64);
    fake.setConfig('focusColor', 'orange');
    expect(fake.panels[0].last.style).toEqual({ fontFamily: 'Georgia', fontSize: 64, focusColor: 'orange' });
  });
});
