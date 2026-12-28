import { useEffect, useState } from 'react';
import type { Entry } from '../core/schema';
import { assemble, bulletFlags, textToSkills, type Draft, type DraftBullet, type DraftEntry } from '../core/draft';
import { checkClaims, hasTerm } from '../core/guard';
import { sourceMap } from '../core/profile';
import type { Application, Settings } from '../storage';
import type { Run } from './App';

function Suggestion({ value, onChange, original, flags, label }: {
  value: { text: string; accepted: boolean }; onChange: (v: { text: string; accepted: boolean }) => void; original: string; flags: string[]; label: string;
}) {
  return (
    <div className="card">
      <textarea aria-label={label} value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} />
      {flags.map((f) => <p key={f} className="warn">Check: {f}</p>)}
      {original !== value.text && <p className="old">Original: {original || '(none)'}</p>}
      <label className="check"><input type="checkbox" checked={value.accepted} onChange={(e) => onChange({ ...value, accepted: e.target.checked })} />Use this version (otherwise the original)</label>
    </div>
  );
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ResumeView({ settings, app, updateApp, busy, run }: {
  settings: Settings; app: Application | null; updateApp: (a: Application) => Promise<void>; busy: boolean; run: Run;
}) {
  const [draft, setDraft] = useState<Draft | null>(app?.draft ?? null);
  useEffect(() => setDraft(app?.draft ?? null), [app?.draft]);

  // Save edits shortly after typing stops.
  useEffect(() => {
    if (!app || !draft || draft === app.draft) return;
    const t = setTimeout(() => void updateApp({ ...app, draft }), 500);
    return () => clearTimeout(t);
  }, [draft]);

  if (!app || !draft) return <p className="notice">Rate a job first, then choose Tailor my resume.</p>;
  const { profile } = app;
  const { keywords } = app.analysis;
  const sources = sourceMap(profile);
  const resume = assemble(profile, draft);
  const everything = [...sources.values()].join('\n');
  const unsupported = textToSkills(draft.skillsText).flatMap((g) => g.items).filter((i) => !hasTerm(everything, i));

  const finalText = JSON.stringify(resume);
  const covered = keywords.filter((k) => hasTerm(finalText, k));
  const absent = keywords.filter((k) => !hasTerm(finalText, k));

  const download = (type: 'docx' | 'pdf') => run(`Creating the ${type === 'pdf' ? 'PDF' : 'Word file'}…`, async () => {
    const blob = type === 'pdf'
      ? await (await import('../export/pdf')).toPdf(resume, settings.pageSize)
      : await (await import('../export/docx')).toDocx(resume, settings.pageSize);
    const name = [profile.contact.name, app.job.company, app.job.title].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').slice(0, 120).trim() || 'Resume';
    save(blob, `${name}.${type}`);
  });

  const entries = (key: 'experience' | 'projects', originals: Entry[]) => originals.map((o) => {
    const de = draft[key].find((x) => x.id === o.id);
    if (!de) return null;
    const edit = (patch: Partial<DraftEntry>) => setDraft({ ...draft, [key]: draft[key].map((x) => (x.id === o.id ? { ...x, ...patch } : x)) });
    const editBullet = (i: number, patch: Partial<DraftBullet>) => edit({ bullets: de.bullets.map((b, j) => (j === i ? { ...b, ...patch } : b)) });
    return (
      <section key={o.id}>
        <div><strong>{o.title}</strong><p className="muted">{[o.organization, o.dates].filter(Boolean).join(', ')}</p></div>
        {de.bullets.map((b, i) => (
          <Suggestion key={i} label={`Bullet ${i + 1} for ${o.title}`} value={b} onChange={(v) => editBullet(i, v)}
            original={b.sourceIds.map((id) => sources.get(id)).filter(Boolean).join(' / ')} flags={bulletFlags(b, o.id, profile, keywords)} />
        ))}
        {de.leftOut.length > 0 && <details>
          <summary>{de.leftOut.length} original bullet{de.leftOut.length > 1 ? 's' : ''} not used in the rewrite</summary>
          {de.leftOut.map((l, i) => (
            <label key={l.id} className="check"><input type="checkbox" checked={l.include}
              onChange={(e) => edit({ leftOut: de.leftOut.map((x, j) => (j === i ? { ...x, include: e.target.checked } : x)) })} />{sources.get(l.id)}</label>
          ))}
        </details>}
      </section>
    );
  });

  return (
    <section>
      <h2>Tailored for {app.job.company || app.job.title || 'this job'}</h2>
      <p className="muted">Read every line before sending. Suggestions that may claim something your profile does not support are switched off.</p>
      <h3>Headline</h3>
      <Suggestion label="Headline" value={draft.headline} onChange={(headline) => setDraft({ ...draft, headline })} original={profile.headline} flags={checkClaims(draft.headline.text, profile, { keywords, strictCaps: true })} />
      <h3>Summary</h3>
      <Suggestion label="Summary" value={draft.summary} onChange={(summary) => setDraft({ ...draft, summary })} original={profile.summary} flags={checkClaims(draft.summary.text, profile, { keywords })} />
      <h3>Skills</h3>
      <textarea aria-label="Skills" value={draft.skillsText} onChange={(e) => setDraft({ ...draft, skillsText: e.target.value })} />
      {unsupported.length > 0 && <p className="warn">Check: not found in your profile: {unsupported.join(', ')}</p>}
      {draft.rejectedSkills.length > 0 && <p className="muted">Left out because your profile does not mention them: {draft.rejectedSkills.join(', ')}</p>}
      {profile.experience.length > 0 && <h3>Experience</h3>}
      {entries('experience', profile.experience)}
      {profile.projects.length > 0 && <h3>Projects</h3>}
      {entries('projects', profile.projects)}
      {keywords.length > 0 && <div className="card">
        <h3>Keywords: {covered.length} of {keywords.length} present</h3>
        {absent.length > 0 && <p className="muted">Not present: {absent.join(', ')}. Add one only if it is true.</p>}
      </div>}
      <div className="sticky row">
        <button className="primary" disabled={busy} onClick={() => download('docx')}>Download Word</button>
        <button className="primary" disabled={busy} onClick={() => download('pdf')}>Download PDF</button>
      </div>
    </section>
  );
}
