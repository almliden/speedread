# SpeedRead

Speed-read Markdown and plain text in VS Code, one word (or a few) at a time, in a fixed position. Also available as a [browser extension](#browser-extension-brave-chrome-edge) for web pages.

## Using it

1. Open a Markdown or plain-text file and put the cursor where you want to start, or select the part you want to read.
2. Press **Ctrl+Alt+R** (Mac: **⌘⌥R**), or click **▶ SpeedRead** in the status bar or the ▶ button in the editor title bar.
3. A reader panel opens beside the editor. Text you've read gets a background in the file.

| Action | In the editor | In the reader panel |
|---|---|---|
| Start / pause / resume | Ctrl+Alt+R (⌘⌥R) | Space |
| Faster / slower | Ctrl+Alt+↑ / ↓ (⌘⌥↑ / ↓) | ↑ / ↓ |
| Previous / next word | (command palette) | ← / → |
| Previous / next sentence | Ctrl+Alt+← / → (⌃⌥← / →) | Shift+← / → |
| Previous / next paragraph | Ctrl+Alt+Shift+← / → (⌃⌥⇧← / →) | Page Up / Page Down |
| Stop | Esc | Esc |

"Previous sentence" goes to the start of the current sentence, or to the one before if you're already at its start, like "previous track" on a music player. The editor shortcuts are only active while reading. On Windows, Ctrl+Alt+← / → normally move an editor between groups.

- **Start somewhere else:** pause, click where you want to continue, then resume. Or jump with the keys above.
- **Read just a part:** select it before starting. Progress and time left are then for the selection.
- **Your place is remembered** per file. Start with the cursor at the top of a file you've partly read and SpeedRead asks whether to continue. You can also run **SpeedRead: Continue Where I Left Off**. Finishing a file forgets the position; reading a selection doesn't change it.
- **Everything you've read stays marked**, even when you jump around. Skipped text isn't marked.
- **The editor scrolls along** to keep the current word visible (turn off with `speedread.followScroll`).
- **Editing pauses reading.** When you resume, reading picks up where it was (or at the cursor, if you moved it).
- **What's read in Markdown:**
  - Read by default: text, link text, `inline code` and tables. Tables are read cell by cell, with a short pause between cells and a longer one after each row.
  - Skipped by default: code blocks and image alt text. You can switch these, and the read-by-default items, under `speedread.read.*`.
  - Never read: front-matter, HTML and link URLs.
- **Plain text:** paragraphs are separated by blank lines. Lines starting with `-`, `*`, `•`, `1.` or `1)` are list items, and the marker isn't read.
- **Several words at a time:** set `speedread.wordsPerFlash` to 2–5. Groups stop at punctuation, so phrases stay together, and the words-per-minute speed stays accurate.
- **Abbreviations** like "e.g.", "Dr." and "t.ex." don't get a sentence pause. Add your own with `speedread.abbreviations`.
- **At the end of a file**, `speedread.atEnd` decides what happens:
  - `stay` (default): keep the highlight and show "Done".
  - `stop`: stop and clear the highlight.
  - `nextFile`: open the next file of the same type in the folder, in file-explorer order, and keep reading.
- **Headings** are shown bold in the link colour, and get the longest pause. The current section's heading is shown at the top of the reader panel.
- **Speed ramps up** over the first few words after each start or resume.
- **Some words stay on screen longer:** the last word of a heading, paragraph or list item, words ending a sentence or clause, and long words.
- **Resuming steps back a few words** so you pick up the context, but never back into the previous paragraph.
- **Very long words are split into parts**, at hyphens where possible (`internationalization` → `internation-` `alization`).
- **Time left** at the current speed is shown in the status bar and the reader panel.

### Settings

| Setting | Default | Meaning |
|---|---|---|
| `speedread.wpm` | 300 | Words per minute (updated when you change speed while reading) |
| `speedread.wpmStep` | 25 | How much faster/slower changes the speed |
| `speedread.rampUpWords` | 10 | Words over which speed ramps up (0 = off) |
| `speedread.rampUpStartFactor` | 0.5 | Starting speed during ramp-up, as a fraction of full speed |
| `speedread.paragraphPause` | 2.5 | How much longer the last word of a paragraph is shown |
| `speedread.headingPause` | 3 | How much longer the last word of a heading is shown |
| `speedread.listItemPause` | 1.8 | How much longer the last word of a list item is shown |
| `speedread.sentencePause` | 2 | How much longer a word ending a sentence is shown |
| `speedread.clausePause` | 1.4 | How much longer a word ending a clause (, ; : —) is shown |
| `speedread.wordLengthFactor` | 0.04 | Extra time per letter beyond 6 (at most twice as long; 0 = off) |
| `speedread.rewindWords` | 3 | Words to step back on resume (0 = off) |
| `speedread.maxWordLength` | 14 | Words longer than this are split into parts |
| `speedread.followScroll` | true | Scroll the editor to keep the current word visible |
| `speedread.showSection` | true | Show the current section's heading in the reader panel |
| `speedread.read.codeBlocks` | false | Read code blocks |
| `speedread.read.tables` | true | Read tables |
| `speedread.read.inlineCode` | true | Read inline code |
| `speedread.read.imageAltText` | false | Read image alt text |
| `speedread.wordsPerFlash` | 1 | Words shown at once (1–5) |
| `speedread.atEnd` | stay | At the end of a file: `stay`, `stop` or `nextFile` |
| `speedread.abbreviations` | [] | Extra abbreviations that don't end a sentence |
| `speedread.fontFamily` | "" | Font of the word (empty = VS Code's interface font) |
| `speedread.fontSize` | 48 | Font size of the word, in pixels |
| `speedread.focusColor` | "" | Colour of the focus letter (empty = the theme's red) |

Look settings (`fontFamily`, `fontSize`, `focusColor`, `showSection`) apply immediately. Reading settings take effect the next time you start reading.

To change the highlight colour, set `speedread.readBackground` in `workbench.colorCustomizations`.

## Browser extension (Brave, Chrome, Edge)

The same reader for web pages. It opens on top of the page and reads the selection, or the page's main text (found with Mozilla's Readability, so menus, ads and footers are left out). Headings, list items, emphasis, code and tables are read the same way as in Markdown.

**Install in Brave:** run `npm install` and `npm run build`. Then open `brave://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `dist/browser` folder. After a rebuild, click the reload icon on the extension's card.

- **Start:** click the SpeedRead toolbar button or press **Alt+Shift+R**. You can also right-click and choose **SpeedRead selection** or **SpeedRead this page**. Press the same button or shortcut again to pause and resume. Change the shortcut at `brave://extensions/shortcuts`.
- **In the reader:** the same keys as the VS Code reader panel (Space, ←/→, Shift+←/→, Page Up/Down, ↑/↓, Esc). Clicking the word plays or pauses; × closes the reader.
- **Move the box** by dragging it anywhere. It stays where you put it, also next time. The page stays visible and usable around it, and typing in the page's own fields isn't taken over by the reader.
- **Read text is marked on the page**: dark blue text on light blue (about 12:1 contrast), and the current word white on dark blue. You can change the colours or turn marking off in the options. The page scrolls along to keep the current word visible (`Scroll along` in the options). The marks go away when you close the reader.
- **Your place is remembered** per page (URL). Starting again on a page you've partly read asks whether to continue.
- **Reading pauses** when you switch to another tab.
- **Settings** (right-click the toolbar button → **Options**) are the same as the VS Code reading settings, plus a light/dark theme. They are synced with your browser profile.
- **Permissions:** only `activeTab`. The extension can read a page only after you click it, use the shortcut or use the context menu on that page. Browser pages (`brave://…`, the Web Store) can't be read; the button shows a red "!" there.

Not in the browser version: `atEnd`.

## Development

```sh
npm install
npm test            # unit + smoke tests (no VS Code needed)
npm run typecheck
npm run build       # bundles into dist/ (dist/browser is the browser extension)
npm run package     # builds speedread-<version>.vsix
npm run icons       # renders media/logo.svg into the PNG icons (checked in)
```

Press **F5** in VS Code to launch a development window with the extension loaded.

## How the code is organised

The design doc (`design/architecture-and-roadmap.md` in the project) has the full map and roadmap. In short, the code is a one-way pipeline:

```
Tokenizer ──Token[]──▶ Timing ──ms──▶ Player ──events──▶ Views
"what to read"         "how long"     "which word now"   "show it"
```

```
src/
├─ extension.ts           wiring only: create views + controller, register commands
├─ core/                  pure logic, never imports `vscode`, unit-tested
│  ├─ token.ts            the Token type everything shares
│  ├─ settings.ts         Settings type + defaults
│  ├─ tokenizer/          document → Token[]  (elementRules.ts: what's read; abbreviations.ts)
│  ├─ timing/             Token → milliseconds (rules/ holds one file per timing rule); time left
│  ├─ player/             state machine; navigation (steps, jumps, rewind); grouping words per flash
│  └─ display/            which letter to centre on (orp.ts); merging read ranges (ranges.ts)
├─ vscode/                connects the core to VS Code
│  ├─ controller.ts       owns the current session; commands call it
│  ├─ session.ts          one document (or selection) + one Player; cursor moves, edits, read ranges
│  ├─ positionStore.ts    remembers where reading stopped, per file
│  ├─ nextFile.ts         finds the next file in the folder (atEnd: nextFile)
│  ├─ commands.ts         command id → controller method
│  ├─ config.ts           VS Code settings → core Settings
│  ├─ context.ts          when-clause keys for keybindings
│  └─ views/              reader panel, highlight, status bar, follow-scroll (each implements View)
├─ webview/               the reader's page, shared by the VS Code panel and the browser overlay
│  ├─ readerView.ts       markup, rendering of RenderMessages, reader keys
│  └─ reader.ts           the VS Code panel's script (runs in the panel, not in Node)
└─ browser/               the browser extension (Manifest V3)
   ├─ manifest.json       version is filled in from package.json by build.mjs
   ├─ background.ts       toolbar button, shortcut, context menu → injects content.ts
   ├─ content.ts          owns the session and overlay on the page (like controller.ts)
   ├─ session.ts          text + one Player (like vscode/session.ts, without editor events)
   ├─ extract.ts          page / selection HTML → Markdown for the core tokenizer
   ├─ pageText.ts         finds the words being read in the live page (by their letters and digits)
   ├─ highlighter.ts      marks read text and the current word (CSS Custom Highlight API)
   ├─ overlay.ts          the reader on top of the page, in a shadow root; dragging
   ├─ settings.ts         chrome.storage.sync → core Settings + look settings
   ├─ positions.ts        remembers where reading stopped, per URL, and where the box was put
   └─ options.*           the options page
media/                    logo.svg (source of all icons) and the VS Code icon
test/
├─ core/                  unit tests for src/core
├─ vscode/                smoke tests of the VS Code layer against a fake `vscode` API
└─ browser/               tests of page extraction, finding words on the page (happy-dom) and browser settings
```

### Adding things

- **A timing behaviour** (e.g. pause at commas): add a file to `src/core/timing/rules/` and list it in `rules/index.ts`.
- **Different Markdown handling:** change the entry in `src/core/tokenizer/elementRules.ts`. To make it a user setting, add it to `ReadOptions` there, to `config.ts` and to `package.json`.
- **A new view:** implement `View` (`src/vscode/views/view.ts`) and add it to the list in `extension.ts`.
- **A new command:** declare it in `package.json`, then map it in `src/vscode/commands.ts`.
