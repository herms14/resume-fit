import type { Analysis, Profile } from './core/schema';
import type { Draft } from './core/draft';

export interface Settings { apiKey: string; model: string; pageSize: 'A4' | 'LETTER' }
export interface Job { title: string; company: string; text: string; url: string }
export interface Application {
  id: string;
  createdAt: number;
  job: Job;
  /** Snapshot, so later profile edits do not break the IDs in this draft. */
  profile: Profile;
  analysis: Analysis;
  draft: Draft | null;
}

export const DEFAULT_SETTINGS: Settings = { apiKey: '', model: 'gpt-6.2-sol', pageSize: 'LETTER' };
const MAX_HISTORY = 100;

const get = async <T>(key: string, fallback: T): Promise<T> => ((await chrome.storage.local.get(key))[key] as T) ?? fallback;

export const loadSettings = async () => ({ ...DEFAULT_SETTINGS, ...(await get<Partial<Settings>>('settings', {})) });
export const saveSettings = (settings: Settings) => chrome.storage.local.set({ settings });
export const loadProfile = () => get<Profile | null>('profile', null);
export const saveProfile = (profile: Profile) => chrome.storage.local.set({ profile });
export const loadApplications = () => get<Application[]>('applications', []);

export async function saveApplication(app: Application) {
  const applications = [app, ...(await loadApplications()).filter((a) => a.id !== app.id)]
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_HISTORY);
  await chrome.storage.local.set({ applications });
  return applications;
}
export async function deleteApplication(id: string) {
  const applications = (await loadApplications()).filter((a) => a.id !== id);
  await chrome.storage.local.set({ applications });
  return applications;
}
