import * as vscode from 'vscode';
import { splitAtOrp } from '../../core/display/orp';
import { formatDuration } from '../../core/timing/remaining';
import type { ReaderCommand, ReaderStyle, RenderMessage, WebviewMessage } from '../../webview/protocol';
import type { ReadingSession } from '../session';
import type { View } from './view';

/**
 * The panel beside the editor that shows one word at a time.
 * The panel's own page lives in src/webview/; this class creates it and
 * sends it a RenderMessage whenever the session changes.
 */
export class ReaderPanel implements View {
  private panel?: vscode.WebviewPanel;
  private session?: ReadingSession;
  /** Display settings. Unlike reading settings, these apply immediately when changed. */
  private showSection = true;
  private style: ReaderStyle = readStyle();
  private readonly configSubscription: vscode.Disposable;

  constructor(
    private readonly extensionUri: vscode.Uri,
    /** Called for key presses in the panel (Space, arrows, Esc). */
    private readonly onCommand: (command: ReaderCommand) => void,
    /** Called when the user closes the panel. */
    private readonly onClosed: () => void,
  ) {
    this.readDisplaySettings();
    this.configSubscription = vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('speedread')) return;
      this.readDisplaySettings();
      this.render();
    });
  }

  bind(session: ReadingSession): vscode.Disposable {
    this.session = session;
    this.ensurePanel();
    const subscription = session.onUpdate.on(() => this.render());
    this.render();
    return {
      dispose: () => {
        subscription.dispose();
        this.session = undefined;
        this.render();
      },
    };
  }

  dispose(): void {
    this.configSubscription.dispose();
    this.panel?.dispose();
  }

  private readDisplaySettings(): void {
    this.showSection = vscode.workspace.getConfiguration('speedread').get('showSection', true);
    this.style = readStyle();
  }

  private ensurePanel(): void {
    if (this.panel) {
      if (!this.panel.visible) this.panel.reveal(undefined, true);
      return;
    }
    const media = vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview');
    this.panel = vscode.window.createWebviewPanel(
      'speedread.reader',
      'SpeedRead',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: true, localResourceRoots: [media], retainContextWhenHidden: true },
    );
    this.panel.webview.html = this.html(this.panel.webview, media);
    this.panel.webview.onDidReceiveMessage((message: WebviewMessage) => {
      if (message.type === 'ready') this.render();
      if (message.type === 'command') this.onCommand(message.command);
    });
    this.panel.onDidDispose(() => {
      this.panel = undefined;
      this.onClosed();
    });
  }

  private render(): void {
    if (!this.panel) return;
    this.panel.webview.postMessage(this.viewModel());
  }

  private viewModel(): RenderMessage {
    const session = this.session;
    if (!session || session.state === 'idle') {
      return {
        type: 'render',
        state: 'none',
        style: this.style,
        message: 'Press Ctrl+Alt+R (⌘⌥R) in a file to start reading',
      };
    }
    const base = {
      type: 'render',
      state: session.state,
      style: this.style,
      wpm: session.wpm,
      progress: session.progress,
      timeLeft: formatDuration(session.timeLeftMs),
      selection: session.isSelection,
    } as const;
    if (session.state === 'finished') {
      return { ...base, message: 'Done. Press Space to read again from the cursor.' };
    }
    const token = session.current;
    if (!token) return base;
    return {
      ...base,
      word: splitAtOrp(token.text),
      emphasis: token.emphasis,
      heading: token.block === 'heading',
      section: this.showSection ? token.section : undefined,
    };
  }

  private html(webview: vscode.Webview, media: vscode.Uri): string {
    const script = webview.asWebviewUri(vscode.Uri.joinPath(media, 'reader.js'));
    const style = webview.asWebviewUri(vscode.Uri.joinPath(media, 'reader.css'));
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${style}">
  <title>SpeedRead</title>
</head>
<body tabindex="0">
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
  </main>
  <script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
  }
}

function readStyle(): ReaderStyle {
  const config = vscode.workspace.getConfiguration('speedread');
  return {
    fontFamily: config.get('fontFamily', ''),
    fontSize: config.get('fontSize', 48),
    focusColor: config.get('focusColor', ''),
  };
}
