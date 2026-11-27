import type { Token } from '../token';

/** A group is never longer than this many characters, so it fits the panel. */
export const MAX_GROUP_LENGTH = 24;

/**
 * Groups words to show several at once (`wordsPerFlash`). Each group becomes
 * one token whose `parts` are the original words, so timing still adds up per
 * word and reading speed stays true to the words-per-minute setting.
 *
 * A group ends early:
 *  - after a clause, sentence or paragraph end (keeps phrases together)
 *  - before a heading or a different kind of block
 *  - around the parts of a split long word (each part is shown on its own)
 *  - when the next word would make it longer than `maxLength` characters
 */
export function groupWords(tokens: Token[], size: number, maxLength = MAX_GROUP_LENGTH): Token[] {
  if (size <= 1) return tokens;

  const result: Token[] = [];
  let group: Token[] = [];
  const flush = () => {
    if (group.length === 1) result.push(group[0]);
    if (group.length > 1) result.push(merge(group));
    group = [];
  };

  tokens.forEach((token, i) => {
    const part = isWordPart(tokens, i);
    const previous = group.at(-1);
    if (
      previous &&
      (part ||
        group.length >= size ||
        token.block !== previous.block ||
        token.startsHeading !== undefined ||
        lengthOf(group) + 1 + token.text.length > maxLength)
    ) {
      flush();
    }
    group.push(token);
    if (part || token.endsClause || token.endsSentence || token.endsParagraph) flush();
  });
  flush();
  return result;
}

/** True if the token is part of a split long word: it touches a neighbour with no space between. */
function isWordPart(tokens: Token[], i: number): boolean {
  return (i > 0 && tokens[i - 1].end === tokens[i].start) || (i + 1 < tokens.length && tokens[i].end === tokens[i + 1].start);
}

function lengthOf(group: Token[]): number {
  return group.reduce((sum, t) => sum + t.text.length, group.length - 1);
}

function merge(group: Token[]): Token {
  const first = group[0];
  const last = group[group.length - 1];
  return {
    text: group.map((t) => t.text).join(' '),
    start: first.start,
    end: last.end,
    // How the group ends is how its last word ends.
    endsClause: last.endsClause,
    endsSentence: last.endsSentence,
    endsParagraph: last.endsParagraph,
    block: first.block,
    startsHeading: first.startsHeading,
    emphasis: group.every((t) => t.emphasis === first.emphasis) ? first.emphasis : undefined,
    section: first.section,
    parts: group,
  };
}
