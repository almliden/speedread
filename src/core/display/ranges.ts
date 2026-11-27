/** A part of the document, as offsets (`end` exclusive). */
export interface OffsetRange {
  start: number;
  end: number;
}

/**
 * Sorts and merges ranges that overlap, or that are separated only by
 * characters for which `isGap` is true (e.g. whitespace between words).
 */
export function mergeRanges(
  ranges: readonly OffsetRange[],
  isGap: (start: number, end: number) => boolean = () => false,
): OffsetRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: OffsetRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last && (range.start <= last.end || isGap(last.end, range.start))) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}
