import { useState } from 'react';
import { MODELS, testKey } from '../ai';
import { saveSettings, type Settings } from '../storage';
import type { Run } from './App';

export function SettingsView({ settings, setSettings, busy, run }: { settings: Settings; setSettings: (s: Settings) => void; busy: boolean; run: Run }) {
  const [form, setForm] = useState(settings);
  const [status, setStatus] = useState('');
  const set = (patch: Partial<Settings>) => { setForm({ ...form, ...patch }); setStatus(''); };

  const save = () => run('Checking your key with OpenAI…', async () => {
    const next = { ...form, apiKey: form.apiKey.trim() };
    await saveSettings(next);
    setSettings(next);
    if (next.apiKey) await testKey(next);
    setStatus(next.apiKey ? 'Saved. Your key works.' : 'Saved.');
  });

  return (
    <section>
      <h2>Settings</h2>
      <label>OpenAI API key
        <input type="password" autoComplete="off" value={form.apiKey} onChange={(e) => set({ apiKey: e.target.value })} placeholder="sk-…" />
      </label>
      <p className="muted">Stored unencrypted in this browser profile and sent only to OpenAI. Set a monthly spending limit on the key.</p>
      <label>AI model
        <select value={form.model} onChange={(e) => set({ model: e.target.value })}>
          {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>
      <label>Page size for exports
        <select value={form.pageSize} onChange={(e) => set({ pageSize: e.target.value as Settings['pageSize'] })}>
          <option value="LETTER">US Letter</option>
          <option value="A4">A4</option>
        </select>
      </label>
      <div className="row"><button className="primary" disabled={busy} onClick={save}>Save</button><span role="status">{status}</span></div>
    </section>
  );
}
