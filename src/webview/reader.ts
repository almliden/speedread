/**
 * Runs inside the reader panel. Renders RenderMessages from the extension
 * and sends key presses back as commands.
 */
import type { RenderMessage, WebviewMessage } from './protocol';
import { commandForKey, createRenderer } from './readerView';

declare function acquireVsCodeApi(): { postMessage(message: WebviewMessage): void };
const vscode = acquireVsCodeApi();

const render = createRenderer(document, document.documentElement);

window.addEventListener('message', (event: MessageEvent<RenderMessage>) => {
  if (event.data.type === 'render') render(event.data);
});

window.addEventListener('keydown', (event) => {
  const command = commandForKey(event);
  if (!command) return;
  event.preventDefault();
  vscode.postMessage({ type: 'command', command });
});

vscode.postMessage({ type: 'ready' });
