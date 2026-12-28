import type { Analysis, Profile, Requirement } from './schema';
import { sourceMap } from './profile';

const WEIGHT = { must: 3, nice: 1 } as const;
const CREDIT = { met: 1, partial: 0.5, missing: 0 } as const;

/** A claim of "met" or "partial" must cite something that is really in the resume. */
export function verifyEvidence(a: Analysis, p: Profile): Analysis {
  const sources = sourceMap(p);
  return {
    ...a,
    requirements: a.requirements.map((r) => {
      const sourceIds = r.sourceIds.filter((id) => sources.has(id));
      const claimed = r.status === 'met' || r.status === 'partial';
      return claimed && sourceIds.length === 0
        ? { ...r, sourceIds, status: 'missing' as const, explanation: `No resume evidence found. ${r.explanation}` }
        : { ...r, sourceIds };
    }),
  };
}

/** Weighted 0-100, or null when nothing can be scored. "unknown" is left out. */
export function score(reqs: Requirement[]): number | null {
  let got = 0;
  let total = 0;
  for (const r of reqs) {
    if (r.status === 'unknown') continue;
    total += WEIGHT[r.importance];
    got += WEIGHT[r.importance] * CREDIT[r.status];
  }
  return total ? Math.round((got / total) * 100) : null;
}

export function competencies(reqs: Requirement[]) {
  const groups = new Map<Requirement['category'], Requirement[]>();
  for (const r of reqs) groups.set(r.category, [...(groups.get(r.category) ?? []), r]);
  return [...groups].map(([category, list]) => ({ category, score: score(list), count: list.length }));
}

export function verdict(s: number | null) {
  if (s === null) return 'Not enough information';
  if (s >= 80) return 'Strong match';
  if (s >= 60) return 'Good match';
  if (s >= 40) return 'Stretch';
  return 'Weak match';
}
