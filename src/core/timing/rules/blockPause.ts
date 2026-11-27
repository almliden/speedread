import type { TimingRule } from '../duration';

/**
 * Pause at the end of a block, so the break is felt. The pause depends on the
 * kind of block: headings get the longest, list items a shorter one.
 * Only one of these applies to a word.
 */
export const blockPause: TimingRule = (token, settings) => {
  if (!token.endsParagraph) return 1;
  switch (token.block) {
    case 'heading':
      return settings.headingPause;
    case 'listItem':
      return settings.listItemPause;
    default:
      return settings.paragraphPause;
  }
};
