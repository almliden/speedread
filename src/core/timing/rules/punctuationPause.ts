import type { TimingRule } from '../duration';

/**
 * Show words ending a sentence or clause longer.
 * Block ends (paragraph, heading, list item) are left to `blockPause`, so the two never stack.
 */
export const punctuationPause: TimingRule = (token, settings) => {
  if (token.endsParagraph) return 1;
  if (token.endsSentence) return settings.sentencePause;
  if (token.endsClause) return settings.clausePause;
  return 1;
};
