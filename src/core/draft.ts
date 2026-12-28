import type { Entry, Profile, Tailored } from './schema';
import { checkClaims, hasTerm } from './guard';
import { sourceMap } from './profile';

export interface DraftBullet { text: string; sourceIds: string[]; accepted: boolean }
export interface DraftEntry {
  id: string;
  bullets: DraftBullet[];
  /** Original bullets the AI did not use, which the user can put back. */
  leftOut: { id: string; include: boolean }[];
}
export interface Draft {
  headline: { text: string; accepted: boolean };
  summary: { text: string; accepted: boolean };
  experience: DraftEntry[];
  projects: DraftEntry[];
  skillsText: string;
  /** Skills the AI suggested that the profile does not support. Never exported. */
  rejectedSkills: string[];
}

export const skillsToText = (s: { name: string; items: string[] }[]) =>
  s.map((g) => (g.name ? `${g.name}: ` : '') + g.items.join(', ')).join('\n');

export const textToSkills = (text: string) =>
  text.split('\n').filter((l) => l.trim()).map((line) => {
    const i = line.indexOf(':');
    return {
      name: i < 0 ? '' : line.slice(0, i).trim(),
      items: line.slice(i + 1).split(',').map((x) => x.trim()).filter(Boolean),
    };
  });

/** Turn AI output into a reviewable draft. Anything flagged starts switched off. */
export function buildDraft(p: Profile, t: Tailored, keywords: string[]): Draft {
  const everything = [...sourceMap(p).values()].join('\n');

  // Driven by the profile, so the AI cannot add, drop or reorder jobs.
  const entries = (originals: Entry[], tailored: Tailored['experience']): DraftEntry[] =>
    originals.map((o) => {
      const bullets = (tailored.find((x) => x.id === o.id)?.bullets ?? [])
        .filter((b) => b.text.trim())
        .map((b) => ({ ...b, accepted: bulletFlags(b, o.id, p, keywords).length === 0 }));
      const used = new Set(bullets.flatMap((b) => b.sourceIds));
      return {
        id: o.id,
        bullets,
        leftOut: o.bullets.filter((b) => !used.has(b.id)).map((b) => ({ id: b.id, include: bullets.length === 0 })),
      };
    });

  const rejectedSkills: string[] = [];
  const skills = t.skills
    .map((g) => ({
      name: g.name,
      items: g.items.filter((i) => hasTerm(everything, i) || (rejectedSkills.push(i), false)),
    }))
    .filter((g) => g.items.length);

  return {
    headline: { text: t.headline, accepted: !!t.headline && !checkClaims(t.headline, p, { keywords, strictCaps: true }).length },
    summary: { text: t.summary, accepted: !!t.summary && !checkClaims(t.summary, p, { keywords }).length },
    experience: entries(p.experience, t.experience),
    projects: entries(p.projects, t.projects),
    skillsText: skillsToText(skills.length ? skills : p.skills),
    rejectedSkills,
  };
}

export function bulletFlags(b: { text: string; sourceIds: string[] }, entryId: string, p: Profile, keywords: string[]) {
  const flags = checkClaims(b.text, p, { sourceIds: b.sourceIds, keywords });
  const foreign = b.sourceIds.some((id) => id !== entryId && !id.startsWith(`${entryId}.`) && !id.startsWith('note'));
  if (foreign) flags.push('Uses experience from a different entry');
  return flags;
}

export interface OutEntry { title: string; organization: string; location: string; dates: string; bullets: string[] }
export interface Resume {
  contact: Profile['contact'];
  headline: string;
  summary: string;
  experience: OutEntry[];
  projects: OutEntry[];
  education: OutEntry[];
  skills: { name: string; items: string[] }[];
  extras: { title: string; bullets: string[] }[];
}

/** Final resume. Titles, employers and dates always come from the profile. */
export function assemble(p: Profile, d: Draft): Resume {
  const pick = (originals: Entry[], drafts: DraftEntry[]): OutEntry[] =>
    originals.map((o) => {
      const de = drafts.find((x) => x.id === o.id);
      const own = new Map(o.bullets.map((b) => [b.id, b.text]));
      const out: string[] = [];
      const add = (s?: string) => { if (s?.trim() && !out.includes(s.trim())) out.push(s.trim()); };
      if (!de) o.bullets.forEach((b) => add(b.text));
      de?.bullets.forEach((b) => (b.accepted ? add(b.text) : b.sourceIds.forEach((id) => add(own.get(id)))));
      de?.leftOut.forEach((l) => l.include && add(own.get(l.id)));
      return { title: o.title, organization: o.organization, location: o.location, dates: o.dates, bullets: out };
    });
  return {
    contact: p.contact,
    headline: d.headline.accepted ? d.headline.text : p.headline,
    summary: d.summary.accepted ? d.summary.text : p.summary,
    experience: pick(p.experience, d.experience),
    projects: pick(p.projects, d.projects),
    education: p.education.map((e) => ({ ...e, bullets: e.bullets.map((b) => b.text) })),
    skills: textToSkills(d.skillsText),
    extras: p.extras.map((x) => ({ title: x.title, bullets: x.bullets.map((b) => b.text) })),
  };
}
