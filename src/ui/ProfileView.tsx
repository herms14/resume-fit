import { useEffect, useState } from 'react';
import type { Bullet, Entry, Profile } from '../core/schema';
import { assignIds } from '../core/profile';
import { skillsToText, textToSkills } from '../core/draft';
import { importResume } from '../ai';
import { readResumeFile } from '../readFile';
import { saveProfile, type Settings } from '../storage';
import type { Run } from './App';

const toLines = (b: Bullet[]) => b.map((x) => x.text).join('\n');
const fromLines = (s: string): Bullet[] => s.split('\n').map((text) => ({ id: '', text }));
const blankEntry = (): Entry => ({ id: crypto.randomUUID(), title: '', organization: '', location: '', dates: '', bullets: [] });

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="grow">{label}<input value={value} onChange={(e) => onChange(e.target.value)} /></label>;
}

function Entries({ title, list, onChange }: { title: string; list: Entry[]; onChange: (l: Entry[]) => void }) {
  const edit = (i: number, patch: Partial<Entry>) => onChange(list.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <section>
      <h3>{title}</h3>
      {list.map((e, i) => (
        <details key={e.id} className="card" open={!e.title}>
          <summary>{[e.title, e.organization].filter(Boolean).join(', ') || 'New entry'}</summary>
          <Field label="Title" value={e.title} onChange={(v) => edit(i, { title: v })} />
          <Field label="Organization" value={e.organization} onChange={(v) => edit(i, { organization: v })} />
          <div className="row">
            <Field label="Dates" value={e.dates} onChange={(v) => edit(i, { dates: v })} />
            <Field label="Location" value={e.location} onChange={(v) => edit(i, { location: v })} />
          </div>
          <label>Bullets, one per line<textarea value={toLines(e.bullets)} onChange={(ev) => edit(i, { bullets: fromLines(ev.target.value) })} /></label>
          <button onClick={() => onChange(list.filter((_, j) => j !== i))}>Remove entry</button>
        </details>
      ))}
      <button onClick={() => onChange([...list, blankEntry()])}>Add to {title.toLowerCase()}</button>
    </section>
  );
}

export function ProfileView({ settings, profile, setProfile, busy, run }: {
  settings: Settings; profile: Profile | null; setProfile: (p: Profile) => void; busy: boolean; run: Run;
}) {
  const [form, setForm] = useState(profile);
  const [skills, setSkills] = useState('');
  const [pasted, setPasted] = useState('');
  const [status, setStatus] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => { setForm(profile); setSkills(skillsToText(profile?.skills ?? [])); setDirty(false); }, [profile]);

  const set = (patch: Partial<Profile>) => { if (form) { setForm({ ...form, ...patch }); setDirty(true); setStatus(''); } };
  const contact = (patch: Partial<Profile['contact']>) => form && set({ contact: { ...form.contact, ...patch } });

  const importText = (getText: () => Promise<string>) => run('Reading your resume. This can take a minute…', async (signal) => {
    const text = await getText();
    const next = await importResume(settings, text, signal);
    // Facts added by hand survive a re-import.
    const merged = assignIds({ ...next, notes: profile?.notes ?? [] });
    await saveProfile(merged);
    setProfile(merged);
    setPasted('');
    setStatus('Imported. Please check everything below before using it.');
  });

  const save = () => run('Saving…', async () => {
    if (!form) return;
    const next = assignIds({ ...form, skills: textToSkills(skills).map((s) => ({ ...s, id: '' })) });
    await saveProfile(next);
    setProfile(next);
    setStatus('Saved.');
  });

  return (
    <section>
      <h2>My profile</h2>
      <p className="muted">Put everything true about your experience here, even if it is too long for one resume. Each tailored resume draws only from this.</p>
      <details className="card" open={!profile}>
        <summary>{profile ? 'Replace by importing a new resume' : 'Import your resume'}</summary>
        <label>PDF, Word (.docx) or text file
          <input type="file" accept=".pdf,.docx,.txt,.md" disabled={busy} onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importText(() => readResumeFile(file));
          }} />
        </label>
        <label>Or paste it<textarea value={pasted} onChange={(e) => setPasted(e.target.value)} /></label>
        <button disabled={busy || pasted.trim().length < 100} onClick={() => importText(async () => pasted)}>Import pasted text</button>
        <p className="muted">The text goes to OpenAI to be organised. Your email and phone number are removed first.</p>
      </details>
      {status && <p role="status">{status}</p>}
      {form && <>
        <h3>Contact</h3>
        <Field label="Name" value={form.contact.name} onChange={(name) => contact({ name })} />
        <div className="row">
          <Field label="Email" value={form.contact.email} onChange={(email) => contact({ email })} />
          <Field label="Phone" value={form.contact.phone} onChange={(phone) => contact({ phone })} />
        </div>
        <Field label="Location" value={form.contact.location} onChange={(location) => contact({ location })} />
        <label>Links, one per line<textarea value={form.contact.links.join('\n')} onChange={(e) => contact({ links: e.target.value.split('\n') })} /></label>
        <Field label="Headline" value={form.headline} onChange={(headline) => set({ headline })} />
        <label>Summary<textarea value={form.summary} onChange={(e) => set({ summary: e.target.value })} /></label>
        <label>Skills, one group per line (Group: a, b, c)<textarea value={skills} onChange={(e) => { setSkills(e.target.value); setDirty(true); setStatus(''); }} /></label>
        <Entries title="Experience" list={form.experience} onChange={(experience) => set({ experience })} />
        <Entries title="Projects" list={form.projects} onChange={(projects) => set({ projects })} />
        <Entries title="Education" list={form.education} onChange={(education) => set({ education })} />
        <h3>Other sections</h3>
        {form.extras.map((x, i) => {
          const edit = (patch: Partial<typeof x>) => set({ extras: form.extras.map((y, j) => (j === i ? { ...y, ...patch } : y)) });
          return (
            <div key={x.id} className="card">
              <Field label="Section title" value={x.title} onChange={(title) => edit({ title })} />
              <label>Items, one per line<textarea value={toLines(x.bullets)} onChange={(e) => edit({ bullets: fromLines(e.target.value) })} /></label>
              <button onClick={() => set({ extras: form.extras.filter((_, j) => j !== i) })}>Remove section</button>
            </div>
          );
        })}
        <button onClick={() => set({ extras: [...form.extras, { id: crypto.randomUUID(), title: '', bullets: [] }] })}>Add a section</button>
        <label>Extra facts, one per line
          <textarea value={toLines(form.notes)} onChange={(e) => set({ notes: fromLines(e.target.value) })} />
        </label>
        <p className="muted">True things that are not on your resume. The AI may use them when tailoring.</p>
        <div className="sticky row"><button className="primary" disabled={busy || !dirty} onClick={save}>Save profile</button>{dirty && <span className="muted">Unsaved changes</span>}</div>
      </>}
    </section>
  );
}
