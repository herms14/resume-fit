import type { Profile } from './schema';
import { sourceMap } from './profile';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-term, case-insensitive match that treats C, C++ and C# as different. */
export function hasTerm(text: string, term: string) {
  const t = term.trim();
  return !!t && new RegExp(`(?<![A-Za-z0-9])${escape(t)}(?![A-Za-z0-9+#])`, 'i').test(text);
}

const numbers = (s: string) =>
  [...s.matchAll(/(?<![A-Za-z\d])\d[\d,.]*/g)].map((m) => m[0].replace(/,/g, '').replace(/\.+$/, ''));

/** Capitalised or symbol-bearing words: names of tools, companies and products. */
function properTerms(text: string, includeSentenceStart: boolean) {
  const out: string[] = [];
  for (const m of text.matchAll(/[A-Za-z][A-Za-z0-9+#./&-]*/g)) {
    const word = m[0].replace(/[./&-]+$/, '');
    const before = text.slice(0, m.index).trimEnd();
    const starts = before === '' || /[.!?:]$/.test(before);
    const innerCap = /[A-Z0-9+#]/.test(word.slice(1));
    if (innerCap || (/^[A-Z]/.test(word) && (includeSentenceStart || !starts))) out.push(word);
  }
  return out;
}

export interface CheckOptions {
  /** IDs the text claims to be based on. Omit to check against the whole profile. */
  sourceIds?: string[];
  keywords?: string[];
  strictCaps?: boolean;
}

/** Reasons the text may claim something the resume does not support. */
export function checkClaims(text: string, p: Profile, opts: CheckOptions = {}): string[] {
  // The question in a saved answer is not evidence: "No (in answer to: Used Kubernetes?)".
  const sources = new Map([...sourceMap(p)].map(([id, t]) => [id, t.replace(/ \(in answer to: [\s\S]*\)$/, '')]));
  const everything = [...sources.values()].join('\n');
  const flags: string[] = [];

  let cited = everything;
  if (opts.sourceIds) {
    const found = opts.sourceIds.filter((id) => sources.has(id));
    if (!found.length) flags.push('Not linked to anything in your profile');
    cited = found.map((id) => sources.get(id)).join('\n');
  }

  const SUPPORTING = /\b(help(ed|ing)?|assist(ed|ing)?|support(ed|ing)?|contribut(ed|ing)|participat(ed|ing))\b/i;
  if (opts.sourceIds && SUPPORTING.test(cited) && !SUPPORTING.test(text)) flags.push('The original describes helping or supporting; this may overstate your role');

  const known = new Set(numbers(cited));
  const newNumbers = [...new Set(numbers(text).filter((n) => !known.has(n)))];
  if (newNumbers.length) flags.push(`Number not in the source: ${newNumbers.join(', ')}`);

  const suspects = [
    ...properTerms(text, !!opts.strictCaps),
    ...(opts.keywords ?? []).filter((k) => hasTerm(text, k)),
  ];
  const unknown = new Map<string, string>();
  for (const s of suspects) if (!hasTerm(everything, s)) unknown.set(s.toLowerCase(), s);
  if (unknown.size) flags.push(`Not found in your profile: ${[...unknown.values()].join(', ')}`);
  return flags;
}
