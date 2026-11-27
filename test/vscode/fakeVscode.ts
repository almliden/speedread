/**
 * A small fake of the `vscode` module: just enough of the API for SpeedRead's
 * VS Code layer to run in tests. Wired up through the alias in vitest.config.ts.
 */
type Listener<T> = (e: T) => void;

export class EventEmitter<T> {
  private listeners = new Set<Listener<T>>();
  event = (listener: Listener<T>) => {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  };
  fire(e: T) {
    for (const l of [...this.listeners]) l(e);
  }
}

export class Disposable {
  constructor(private fn: () => void) {}
  static from(...items: { dispose(): unknown }[]) {
    return new Disposable(() => items.forEach((i) => i.dispose()));
  }
  dispose() {
    this.fn();
  }
}

export class Position {
  constructor(
    readonly line: number,
    readonly character: number,
    readonly offset: number,
  ) {}
}
export class Range {
  constructor(
    readonly start: Position,
    readonly end: Position,
  ) {}
  contains(other: Range) {
    return this.start.offset <= other.start.offset && other.end.offset <= this.end.offset;
  }
}
export class ThemeColor {
  constructor(readonly id: string) {}
}
export class FakeUri {
  constructor(
    readonly path: string,
    readonly scheme = 'file',
  ) {}
  with(change: { path?: string }) {
    return new FakeUri(change.path ?? this.path, this.scheme);
  }
  toString() {
    return `${this.scheme}://${this.path}`;
  }
}
export const Uri = {
  file: (path: string) => new FakeUri(path),
  joinPath: (base: { path: string }, ...parts: string[]) => new FakeUri([base.path, ...parts].join('/')),
};
export const FileType = { File: 1, Directory: 2 };
export const ViewColumn = { Beside: -2 };
export const StatusBarAlignment = { Left: 1, Right: 2 };
export const DecorationRangeBehavior = { ClosedClosed: 1 };
export const ConfigurationTarget = { Global: 1 };
export const TextEditorRevealType = { InCenterIfOutsideViewport: 2 };

// ── Documents and editors ────────────────────────────────────────────

export class FakeDocument {
  constructor(
    public text: string,
    readonly languageId = 'markdown',
    readonly uri: FakeUri = Uri.file('/notes.md'),
  ) {}
  getText() {
    return this.text;
  }
  offsetAt(position: Position) {
    return position.offset;
  }
  positionAt(offset: number) {
    const before = this.text.slice(0, offset).split('\n');
    return new Position(before.length - 1, before.at(-1)!.length, offset);
  }
}

export function selection(doc: FakeDocument, from: number, to = from) {
  const start = doc.positionAt(from);
  const end = doc.positionAt(to);
  return { anchor: start, active: end, start, end, isEmpty: from === to };
}

export class FakeEditor {
  decorations = new Map<unknown, Range[]>();
  selection: ReturnType<typeof selection>;
  /** What's on screen; by default the whole document. */
  visibleRanges: Range[];
  revealed: Range[] = [];
  constructor(readonly document: FakeDocument, cursorOffset = 0) {
    this.selection = selection(document, cursorOffset);
    this.visibleRanges = [new Range(document.positionAt(0), document.positionAt(1e9))];
  }
  setDecorations(type: unknown, ranges: Range[]) {
    this.decorations.set(type, ranges);
  }
  revealRange(range: Range) {
    this.revealed.push(range);
  }
}

/** In-memory stand-in for ExtensionContext.workspaceState. */
export class FakeMemento {
  private values = new Map<string, unknown>();
  get<T>(key: string, fallback?: T): T {
    return (this.values.has(key) ? this.values.get(key) : fallback) as T;
  }
  update(key: string, value: unknown) {
    this.values.set(key, value);
    return Promise.resolve();
  }
}

// ── Test controls ────────────────────────────────────────────────────

export const fake = {
  config: {} as Record<string, unknown>,
  context: {} as Record<string, unknown>,
  messages: [] as string[],
  /** The button the user "clicks" in the next information message. */
  answer: undefined as string | undefined,
  statusBarItems: [] as { text: string; visible: boolean }[],
  panels: [] as FakePanel[],
  onDidChangeTextDocument: new EventEmitter<unknown>(),
  onDidChangeTextEditorSelection: new EventEmitter<unknown>(),
  onDidChangeVisibleTextEditors: new EventEmitter<unknown>(),
  onDidChangeActiveTextEditor: new EventEmitter<unknown>(),
  onDidCloseTextDocument: new EventEmitter<unknown>(),
  onDidChangeConfiguration: new EventEmitter<unknown>(),
  /** Files on "disk": path → text. Used by readDirectory and openTextDocument. */
  files: {} as Record<string, string>,
  /** Documents opened in an editor with showTextDocument. */
  shown: [] as FakeDocument[],

  /** Changes a setting and fires the configuration change event. */
  setConfig(key: string, value: unknown) {
    this.config[key] = value;
    this.onDidChangeConfiguration.fire({ affectsConfiguration: (section: string) => section === 'speedread' });
  },

  reset() {
    this.config = {};
    this.context = {};
    this.messages = [];
    this.answer = undefined;
    this.statusBarItems = [];
    this.panels = [];
    this.files = {};
    this.shown = [];
    window.activeTextEditor = undefined;
    window.visibleTextEditors = [];
  },

  /** Replaces the document text and fires a change event, like typing would. */
  edit(doc: FakeDocument, offset: number, deleteLength: number, insert: string) {
    doc.text = doc.text.slice(0, offset) + insert + doc.text.slice(offset + deleteLength);
    this.onDidChangeTextDocument.fire({
      document: doc,
      contentChanges: [{ rangeOffset: offset, rangeLength: deleteLength, text: insert }],
    });
  },

  moveCursor(editor: FakeEditor, offset: number) {
    editor.selection = selection(editor.document, offset);
    this.onDidChangeTextEditorSelection.fire({ textEditor: editor, selections: [editor.selection] });
  },
};

export class FakePanel {
  visible = true;
  posted: any[] = [];
  private receive = new EventEmitter<unknown>();
  private disposeEmitter = new EventEmitter<void>();
  webview = {
    html: '',
    cspSource: 'vscode-resource:',
    asWebviewUri: (uri: unknown) => uri,
    postMessage: (m: unknown) => {
      this.posted.push(m);
      return Promise.resolve(true);
    },
    onDidReceiveMessage: this.receive.event,
  };
  onDidDispose = this.disposeEmitter.event;
  reveal() {
    this.visible = true;
  }
  /** Simulates a message from the webview page. */
  send(message: unknown) {
    this.receive.fire(message);
  }
  dispose() {
    this.disposeEmitter.fire();
  }
  get last() {
    return this.posted.at(-1);
  }
}

// ── The API surface used by the extension ────────────────────────────

export const window = {
  activeTextEditor: undefined as FakeEditor | undefined,
  visibleTextEditors: [] as FakeEditor[],
  createTextEditorDecorationType: () => ({ dispose() {} }),
  createStatusBarItem: () => {
    const item = {
      text: '',
      tooltip: '',
      command: '',
      visible: false,
      show() {
        item.visible = true;
      },
      hide() {
        item.visible = false;
      },
      dispose() {},
    };
    fake.statusBarItems.push(item);
    return item;
  },
  createWebviewPanel: () => {
    const panel = new FakePanel();
    fake.panels.push(panel);
    return panel;
  },
  showInformationMessage: (m: string) => {
    fake.messages.push(m);
    return Promise.resolve(fake.answer);
  },
  onDidChangeTextEditorSelection: fake.onDidChangeTextEditorSelection.event,
  onDidChangeVisibleTextEditors: fake.onDidChangeVisibleTextEditors.event,
  onDidChangeActiveTextEditor: fake.onDidChangeActiveTextEditor.event,
  showTextDocument: (doc: FakeDocument) => {
    fake.shown.push(doc);
    const editor = new FakeEditor(doc);
    window.visibleTextEditors = [...window.visibleTextEditors, editor];
    return Promise.resolve(editor);
  },
};

export const workspace = {
  getConfiguration: () => ({
    get: (key: string, fallback: unknown) => fake.config[key] ?? fallback,
    update: (key: string, value: unknown) => {
      fake.config[key] = value;
      return Promise.resolve();
    },
  }),
  onDidChangeTextDocument: fake.onDidChangeTextDocument.event,
  onDidCloseTextDocument: fake.onDidCloseTextDocument.event,
  onDidChangeConfiguration: fake.onDidChangeConfiguration.event,
  openTextDocument: (uri: FakeUri) => Promise.resolve(new FakeDocument(fake.files[uri.path], 'markdown', uri)),
  fs: {
    readDirectory: (folder: FakeUri) => {
      const prefix = folder.path + '/';
      const names = Object.keys(fake.files)
        .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .map((p) => [p.slice(prefix.length), FileType.File]);
      return Promise.resolve(names);
    },
  },
};

export const commands = {
  executeCommand: (id: string, key: string, value: unknown) => {
    if (id === 'setContext') fake.context[key] = value;
    return Promise.resolve();
  },
  registerCommand: () => ({ dispose() {} }),
};
