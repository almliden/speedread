/** Background → content script. */
export interface ReadMessage {
  type: 'speedread';
  /**
   * toggle:    play/pause; when nothing is open, read the selection if there is one, otherwise the page
   * selection: read the selection
   * page:      read the page's main text
   */
  action: 'toggle' | 'selection' | 'page';
  /** The selected text from the context menu (used when the selection isn't in the DOM, e.g. in a text field). */
  selectionText?: string;
}

export function isReadMessage(message: unknown): message is ReadMessage {
  return (message as ReadMessage | undefined)?.type === 'speedread';
}
