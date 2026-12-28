import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../core/schema';
import { friendlyError } from '../ai';
import { DEFAULT_SETTINGS, loadApplications, loadProfile, loadSettings, saveApplication, type Application, type Settings } from '../storage';
import { JobView } from './JobView';
import { ProfileView } from './ProfileView';
import { ResumeView } from './ResumeView';
import { SettingsView } from './SettingsView';

const TABS = { job: 'Job', resume: 'Tailored', profile: 'My profile', settings: 'Settings' } as const;
export type Tab = keyof typeof TABS;
export type Run = (label: string, task: (signal: AbortSignal) => Promise<void>) => Promise<void>;

export function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('job');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [history, setHistory] = useState<Application[]>([]);
  const [app, setApp] = useState<Application | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    void Promise.all([loadSettings(), loadProfile(), loadApplications()]).then(([s, p, h]) => {
      setSettings(s);
      setProfile(p);
      setHistory(h);
      setTab(!s.apiKey ? 'settings' : !p ? 'profile' : 'job');
      setReady(true);
    }).catch((e) => setError(friendlyError(e)));
  }, []);

  const run: Run = async (label, task) => {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(label);
    setError('');
    try {
      await task(controller.signal);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      abort.current = null;
      setBusy('');
    }
  };

  const updateApp = async (next: Application) => {
    setApp(next);
    setHistory(await saveApplication(next));
  };

  return (
    <>
      <nav>
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setError(''); }}>{TABS[t]}</button>
        ))}
      </nav>
      <main>
        {busy && <div className="notice row" role="status"><span className="grow">{busy}</span><button onClick={() => abort.current?.abort()}>Cancel</button></div>}
        {error && <div className="notice error" role="alert">{error}</div>}
        {ready && <>
          {/* Hidden rather than unmounted, so unsaved text survives switching tabs. */}
          <div hidden={tab !== 'job'}><JobView {...{ settings, profile, history, setHistory, app, setApp, updateApp, busy: !!busy, run, setTab }} setProfile={setProfile} /></div>
          <div hidden={tab !== 'resume'}><ResumeView key={app?.id} {...{ settings, app, updateApp, busy: !!busy, run }} /></div>
          <div hidden={tab !== 'profile'}><ProfileView {...{ settings, profile, setProfile, busy: !!busy, run }} /></div>
          <div hidden={tab !== 'settings'}><SettingsView {...{ settings, setSettings, busy: !!busy, run }} /></div>
        </>}
      </main>
    </>
  );
}
