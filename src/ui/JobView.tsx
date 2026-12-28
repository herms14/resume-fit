import { useState } from 'react';
import type { Profile, Requirement } from '../core/schema';
import { extractJob } from '../core/extract';
import { assignIds, sourceMap } from '../core/profile';
import { competencies, score, verdict } from '../core/score';
import { analyse, tailor } from '../ai';
import { deleteApplication, saveProfile, type Application, type Job, type Settings } from '../storage';
import type { Run, Tab } from './App';

const EMPTY: Job = { title: '', company: '', text: '', url: '' };
const LABEL = { met: 'Met', partial: 'Partly met', missing: 'Missing', unknown: 'Check yourself' };
const TONE = { met: 'good', partial: 'warn', missing: 'bad', unknown: 'muted' };
const CATEGORY: Record<Requirement['category'], string> = {
  technical_skill: 'Technical skills', experience: 'Experience', domain_knowledge: 'Domain knowledge',
  education_certification: 'Education and certifications', soft_skill: 'Soft skills', logistics: 'Logistics',
};
const tone = (s: number | null) => (s === null ? 'muted' : s >= 60 ? 'good' : s >= 40 ? 'warn' : 'bad');

async function readCurrentTab() {
  const fixed = Number(new URLSearchParams(location.search).get('tabId'));
  const tabId = fixed || (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
  if (!tabId) throw new Error('No job page is open.');
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: extractJob });
    if (r?.result) return r.result;
  } catch { /* no access to this page */ }
  throw new Error('This page cannot be read yet. Click the Resume Fit icon in the toolbar while on the job page and try again, or paste the description below.');
}

interface Props {
  settings: Settings; profile: Profile | null; setProfile: (p: Profile) => void;
  history: Application[]; setHistory: (h: Application[]) => void;
  app: Application | null; setApp: (a: Application | null) => void; updateApp: (a: Application) => Promise<void>;
  busy: boolean; run: Run; setTab: (t: Tab) => void;
}

export function JobView({ settings, profile, setProfile, history, setHistory, app, setApp, updateApp, busy, run, setTab }: Props) {
  const [job, setJob] = useState<Job>(EMPTY);
  const [method, setMethod] = useState('');

  const read = () => run('Reading the page…', async () => {
    const found = await readCurrentTab();
    setApp(null);
    setJob({ title: found.title, company: found.company, text: found.text, url: found.url });
    setMethod(found.method);
  });

  const runAnalysis = (p: Profile, target: Job, existing?: Application) => run('Comparing the job with your profile. This can take a minute…', async (signal) => {
    const analysis = await analyse(settings, p, target.text, signal);
    await updateApp({
      id: existing?.id ?? crypto.randomUUID(), createdAt: existing?.createdAt ?? Date.now(),
      job: { ...target, title: target.title || analysis.jobTitle, company: target.company || analysis.company },
      profile: p, analysis, draft: null,
    });
  });

  const runTailor = () => app && run('Tailoring your resume. This can take a minute or two…', async (signal) => {
    const draft = await tailor(settings, app.profile, app.job.text, app.analysis, signal);
    await updateApp({ ...app, draft });
    setTab('resume');
  });

  if (app) {
    return <Results {...{ app, busy, runTailor, profile }}
      back={() => { setJob(app.job); setMethod(''); setApp(null); }}
      openDraft={() => setTab('resume')}
      addFacts={async (facts) => {
        if (!profile) return;
        const next = assignIds({ ...profile, notes: [...profile.notes, ...facts.map((text) => ({ id: '', text }))] });
        await saveProfile(next);
        setProfile(next);
        await runAnalysis(next, app.job, app);
      }} />;
  }

  return (
    <section>
      <h2>Check a job</h2>
      <button className="primary" disabled={busy} onClick={read}>Read job from this page</button>
      {method && <p className="muted">Read from {method}. Check that it is the right job and the full description.</p>}
      <div className="row">
        <label className="grow">Job title<input value={job.title} onChange={(e) => setJob({ ...job, title: e.target.value })} /></label>
        <label className="grow">Company<input value={job.company} onChange={(e) => setJob({ ...job, company: e.target.value })} /></label>
      </div>
      <label>Job description<textarea rows={8} value={job.text} placeholder="Read it from the page, or paste it here" onChange={(e) => setJob({ ...job, text: e.target.value })} /></label>
      {!profile && <p className="notice">Import your resume under My profile first.</p>}
      <button className="primary" disabled={busy || !profile || job.text.trim().length < 100} onClick={() => profile && runAnalysis(profile, job)}>Rate my fit</button>
      {history.length > 0 && <>
        <h3>Past jobs</h3>
        {history.map((h) => (
          <div key={h.id} className="card row">
            <button className="link grow" disabled={busy} onClick={() => setApp(h)}>{h.job.title || 'Untitled job'}{h.job.company && `, ${h.job.company}`}</button>
            <span>{score(h.analysis.requirements) ?? '?'}%</span>
            <button disabled={busy} aria-label={`Delete ${h.job.title}`} onClick={async () => setHistory(await deleteApplication(h.id))}>Delete</button>
          </div>
        ))}
      </>}
    </section>
  );
}

function Results({ app, busy, profile, runTailor, back, openDraft, addFacts }: {
  app: Application; busy: boolean; profile: Profile | null; runTailor: () => void; back: () => void; openDraft: () => void; addFacts: (f: string[]) => Promise<void>;
}) {
  const { analysis, job } = app;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const sources = sourceMap(app.profile);
  const total = score(analysis.requirements);
  const order = { missing: 0, partial: 1, unknown: 2, met: 3 };
  const sorted = [...analysis.requirements].sort((a, b) => (a.importance === b.importance ? order[a.status] - order[b.status] : a.importance === 'must' ? -1 : 1));
  const missingMust = analysis.requirements.filter((r) => r.importance === 'must' && r.status === 'missing').length;
  const facts = analysis.questions.filter((q) => answers[q]?.trim()).map((q) => `${answers[q]!.trim()} (in answer to: ${q})`);

  return (
    <section>
      <button className="link" disabled={busy} onClick={back}>Back to jobs</button>
      <div><h2>{job.title || 'Untitled job'}</h2><p className="muted">{job.company}</p></div>
      <div className="card">
        <div className="row"><span className={`score ${tone(total)}`}>{total === null ? '?' : `${total}%`}</span><div className="grow"><strong>{verdict(total)}</strong>
          <p className="muted">{missingMust ? `${missingMust} must-have${missingMust > 1 ? 's' : ''} missing` : 'No must-haves missing'}</p></div></div>
        <p className="muted">How much of the posting your profile supports. Must-haves count three times as much. It is not your chance of being hired.</p>
      </div>
      <div className="row">
        <button className="primary" disabled={busy} onClick={runTailor}>{app.draft ? 'Tailor again' : 'Tailor my resume'}</button>
        {app.draft && <button onClick={openDraft}>Open tailored resume</button>}
      </div>
      <h3>Your competencies</h3>
      {competencies(analysis.requirements).map((c) => (
        <div key={c.category}>
          <div className="row"><span className="grow">{CATEGORY[c.category]}</span><span>{c.score === null ? 'Check yourself' : `${c.score}%`}</span></div>
          <div className="bar"><i style={{ width: `${c.score ?? 0}%` }} /></div>
        </div>
      ))}
      <h3>Requirements</h3>
      <div>{sorted.map((r, i) => (
        <details key={i} className="req">
          <summary><strong className={TONE[r.status]}>{LABEL[r.status]}</strong>{r.importance === 'nice' && <span className="muted"> (nice to have)</span>}: {r.text}</summary>
          <p>{r.explanation}</p>
          {r.sourceIds.length > 0 && <ul className="old">{r.sourceIds.map((id) => <li key={id}>{sources.get(id)}</li>)}</ul>}
        </details>
      ))}</div>
      {analysis.strengths.length > 0 && <><h3>Your strengths here</h3><ul>{analysis.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
      {analysis.questions.length > 0 && profile && <div className="card">
        <h3>Did your resume leave something out?</h3>
        <p className="muted">Answer only what is true, and name the job where it happened. Answers are saved to your profile as extra facts.</p>
        {analysis.questions.map((q) => (
          <label key={q}>{q}<textarea value={answers[q] ?? ''} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} /></label>
        ))}
        <button disabled={busy || !facts.length} onClick={() => addFacts(facts)}>Save answers and rate again</button>
      </div>}
    </section>
  );
}
