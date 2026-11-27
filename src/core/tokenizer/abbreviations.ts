/**
 * Abbreviations end with a full stop but don't end a sentence, so they
 * shouldn't get the sentence pause. Compared in lower case.
 * Users can add their own with the `speedread.abbreviations` setting.
 */
export const defaultAbbreviations: readonly string[] = [
  // English
  'e.g.', 'i.e.', 'vs.', 'cf.', 'approx.', 'ca.', 'incl.', 'esp.', 'no.', 'nos.', 'fig.', 'figs.',
  'p.', 'pp.', 'vol.', 'ch.', 'sec.', 'ed.', 'eds.', 'dr.', 'mr.', 'mrs.', 'ms.', 'prof.',
  'st.', 'jr.', 'sr.', 'mt.', 'u.s.', 'u.k.', 'a.m.', 'p.m.', 'jan.', 'feb.', 'mar.', 'apr.',
  'jun.', 'jul.', 'aug.', 'sep.', 'sept.', 'oct.', 'nov.', 'dec.',
  // Swedish
  't.ex.', 'bl.a.', 'dvs.', 'm.m.', 's.k.', 'resp.', 'fr.o.m.', 't.o.m.', 'f.d.', 'o.d.', 'jfr.',
  'kap.', 'nr.', 'st.', 'tel.',
];

/** Quotes and brackets that may follow a word, e.g. `(e.g.)`. */
const TRAILING = /["'”’)\]]+$/;
const LEADING = /^["'“‘(\[]+/;

/**
 * True if `word` is an abbreviation (from `known`, compared in lower case)
 * or a single capital initial like "J.".
 */
export function isAbbreviation(word: string, known: ReadonlySet<string>): boolean {
  const bare = word.replace(TRAILING, '').replace(LEADING, '');
  if (/^\p{Lu}\.$/u.test(bare)) return true;
  return known.has(bare.toLowerCase());
}

/** The default abbreviations plus `extra`, ready for `isAbbreviation`. */
export function abbreviationSet(extra: readonly string[] = []): Set<string> {
  return new Set([...defaultAbbreviations, ...extra].map((a) => a.toLowerCase()));
}
