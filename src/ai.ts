import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import type { z } from 'zod';
import { Analysis, ImportedResume, Tailored, type Profile } from './core/schema';
import { ANALYSE_SYSTEM, IMPORT_SYSTEM, TAILOR_SYSTEM, analyseInput, tailorInput } from './core/prompts';
import { profileFromImport, redactContact } from './core/profile';
import { verifyEvidence } from './core/score';
import { buildDraft, type Draft } from './core/draft';
import type { Settings } from './storage';

export const MODELS = [
  { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol: balanced (recommended)' },
  { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra: strongest, costs about 4x more' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna: cheapest, less careful' },
];

// The key is the user's own, kept in extension-only storage, and this is a personal
// extension without a server, so calling OpenAI from the browser is intentional.
const client = (s: Settings) => new OpenAI({ apiKey: s.apiKey, dangerouslyAllowBrowser: true, timeout: 5 * 60_000, maxRetries: 2 });

async function ask<T extends z.ZodType>(
  s: Settings, name: string, schema: T, instructions: string, input: string, effort: 'low' | 'medium', signal?: AbortSignal,
): Promise<z.infer<T>> {
  if (!s.apiKey) throw new Error('Add your OpenAI API key in Settings first.');
  const res = await client(s).responses.parse({
    model: s.model,
    instructions,
    input,
    reasoning: { effort },
    max_output_tokens: 32_000,
    store: false,
    text: { format: zodTextFormat(schema, name) },
  }, { signal });

  for (const item of res.output) {
    if (item.type !== 'message') continue;
    for (const part of item.content) if (part.type === 'refusal') throw new Error(`The AI declined this request: ${part.refusal}`);
  }
  if (res.status !== 'completed' || !res.output_parsed) {
    throw new Error(`The AI response was incomplete (${res.incomplete_details?.reason ?? res.status}). Please try again.`);
  }
  return res.output_parsed as z.infer<T>;
}

export async function importResume(s: Settings, text: string, signal?: AbortSignal): Promise<Profile> {
  const { email, phone, redacted } = redactContact(text);
  return profileFromImport(await ask(s, 'resume', ImportedResume, IMPORT_SYSTEM, redacted, 'low', signal), email, phone);
}

export async function analyse(s: Settings, p: Profile, job: string, signal?: AbortSignal): Promise<Analysis> {
  const a = await ask(s, 'fit_analysis', Analysis, ANALYSE_SYSTEM, analyseInput(p, job), 'medium', signal);
  if (!a.requirements.length) throw new Error('No job requirements were found in that text. Check that it is the full job description.');
  return verifyEvidence(a, p);
}

export async function tailor(s: Settings, p: Profile, job: string, a: Analysis, signal?: AbortSignal): Promise<Draft> {
  const t = await ask(s, 'tailored_resume', Tailored, TAILOR_SYSTEM, tailorInput(p, job, a), 'medium', signal);
  return buildDraft(p, t, a.keywords);
}

export async function testKey(s: Settings) {
  await client(s).models.retrieve(s.model);
}

export function friendlyError(e: unknown): string {
  if (e instanceof OpenAI.APIUserAbortError) return 'Cancelled.';
  if (e instanceof OpenAI.AuthenticationError) return 'OpenAI rejected the API key. Check it in Settings.';
  if (e instanceof OpenAI.PermissionDeniedError || e instanceof OpenAI.NotFoundError) return 'Your OpenAI account cannot use this model. Choose another in Settings.';
  if (e instanceof OpenAI.RateLimitError) {
    return e.code === 'insufficient_quota'
      ? 'Your OpenAI account has no credit left. Add some under Billing on the OpenAI site.'
      : 'OpenAI is rate limiting your account. Wait a minute and try again.';
  }
  if (e instanceof OpenAI.APIConnectionError) return 'Could not reach OpenAI. Check your internet connection.';
  return e instanceof Error ? e.message : String(e);
}
