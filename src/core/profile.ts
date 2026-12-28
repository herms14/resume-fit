import type { Bullet, Entry, ImportedResume, Profile } from './schema';

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /[+(]?\d[\d ().\-\u2013]{7,}\d/g;

/** Pull email and phone out locally so they are never sent to the AI. */
export function redactContact(text: string) {
  const email = text.match(EMAIL)?.[0] ?? '';
  const phone = [...text.matchAll(PHONE)]
    .map((m) => m[0])
    .find((p) => {
      const digits = p.replace(/\D/g, '').length;
      const looksLikeYears = /^\W*(19|20)\d\d\s*[-\u2013. ]\s*(19|20)\d\d/.test(p);
      return !looksLikeYears && digits <= 15 && digits >= (p.startsWith('+') ? 8 : 9);
    }) ?? '';
  let redacted = text;
  if (email) redacted = redacted.replace(new RegExp(EMAIL.source, 'g'), '[email]');
  if (phone) redacted = redacted.replaceAll(phone, '[phone]');
  return { email, phone, redacted };
}

/** Give every citable item a short, unique ID. Existing content is kept in order. */
export function assignIds(p: Profile): Profile {
  const bullets = (prefix: string, list: Bullet[]) =>
    list.filter((b) => b.text.trim()).map((b, i) => ({ id: `${prefix}.${i + 1}`, text: b.text.trim() }));
  const entries = (prefix: string, list: Entry[]) =>
    list.map((e, i) => ({ ...e, id: `${prefix}${i + 1}`, bullets: bullets(`${prefix}${i + 1}`, e.bullets) }));
  return {
    ...p,
    experience: entries('exp', p.experience),
    projects: entries('proj', p.projects),
    education: entries('edu', p.education),
    skills: p.skills.map((s, i) => ({ ...s, id: `skill${i + 1}` })),
    extras: p.extras.map((x, i) => ({ ...x, id: `extra${i + 1}`, bullets: bullets(`extra${i + 1}`, x.bullets) })),
    notes: bullets('note', p.notes),
  };
}

export function profileFromImport(r: ImportedResume, email: string, phone: string): Profile {
  const b = (list: string[]) => list.map((text) => ({ id: '', text }));
  const e = (list: ImportedResume['experience']) => list.map((x) => ({ ...x, id: '', bullets: b(x.bullets) }));
  return assignIds({
    contact: { name: r.name, email, phone, location: r.location, links: r.links.filter((l) => !l.includes('[')) },
    headline: r.headline,
    summary: r.summary,
    experience: e(r.experience),
    projects: e(r.projects),
    education: e(r.education),
    skills: r.skills.map((s) => ({ ...s, id: '' })),
    extras: r.extras.map((x) => ({ id: '', title: x.title, bullets: b(x.bullets) })),
    notes: [],
  });
}

/** Map of every citable ID to its text. */
export function sourceMap(p: Profile): Map<string, string> {
  const m = new Map<string, string>();
  if (p.headline) m.set('headline', p.headline);
  if (p.summary) m.set('summary', p.summary);
  for (const e of [...p.experience, ...p.projects, ...p.education]) {
    m.set(e.id, [e.title, e.organization, e.location, e.dates].filter(Boolean).join(', '));
    for (const b of e.bullets) m.set(b.id, b.text);
  }
  for (const s of p.skills) m.set(s.id, `${s.name}: ${s.items.join(', ')}`);
  for (const x of p.extras) {
    m.set(x.id, x.title);
    for (const b of x.bullets) m.set(b.id, b.text);
  }
  for (const n of p.notes) m.set(n.id, n.text);
  return m;
}

/** The profile as sent to the AI: no contact block at all. */
export function profileForAI(p: Profile) {
  const { contact: _contact, ...rest } = p;
  return rest;
}
