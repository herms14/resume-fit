import { z } from 'zod';

const Bullet = z.object({ id: z.string(), text: z.string() });
const Entry = z.object({
  id: z.string(),
  title: z.string(),
  organization: z.string(),
  location: z.string(),
  dates: z.string(),
  bullets: z.array(Bullet),
});

export const Profile = z.object({
  contact: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    links: z.array(z.string()),
  }),
  headline: z.string(),
  summary: z.string(),
  experience: z.array(Entry),
  projects: z.array(Entry),
  education: z.array(Entry),
  skills: z.array(z.object({ id: z.string(), name: z.string(), items: z.array(z.string()) })),
  /** Certifications, awards, languages, volunteering and anything else. */
  extras: z.array(z.object({ id: z.string(), title: z.string(), bullets: z.array(Bullet) })),
  /** True facts the user added that are not on the original resume. */
  notes: z.array(Bullet),
});
export type Profile = z.infer<typeof Profile>;
export type Entry = z.infer<typeof Entry>;
export type Bullet = z.infer<typeof Bullet>;

// ---- What the model returns. IDs and email/phone are added by our code. ----

const ImportedEntry = z.object({
  title: z.string().describe('Job title, degree, or project name'),
  organization: z.string().describe('Employer, school, or empty string'),
  location: z.string(),
  dates: z.string().describe('Exactly as written, e.g. "Jan 2020 - Present"'),
  bullets: z.array(z.string()),
});
export const ImportedResume = z.object({
  name: z.string(),
  location: z.string(),
  links: z.array(z.string()),
  headline: z.string(),
  summary: z.string(),
  experience: z.array(ImportedEntry),
  projects: z.array(ImportedEntry),
  education: z.array(ImportedEntry),
  skills: z.array(z.object({ name: z.string(), items: z.array(z.string()) })),
  extras: z.array(z.object({ title: z.string(), bullets: z.array(z.string()) })),
});
export type ImportedResume = z.infer<typeof ImportedResume>;

export const CATEGORIES = ['technical_skill', 'experience', 'domain_knowledge', 'education_certification', 'soft_skill', 'logistics'] as const;
export const STATUSES = ['met', 'partial', 'missing', 'unknown'] as const;

export const Requirement = z.object({
  text: z.string().describe('One requirement, short and specific'),
  category: z.enum(CATEGORIES),
  importance: z.enum(['must', 'nice']),
  explanation: z.string().describe('One sentence justifying the status'),
  sourceIds: z.array(z.string()).describe('IDs from the resume that prove it; empty when missing or unknown'),
  status: z.enum(STATUSES),
});
export type Requirement = z.infer<typeof Requirement>;

export const Analysis = z.object({
  jobTitle: z.string(),
  company: z.string(),
  requirements: z.array(Requirement),
  keywords: z.array(z.string()).describe('Specific tools, skills and terms an applicant tracking system would search for'),
  strengths: z.array(z.string()),
  questions: z.array(z.string()).describe('Questions for the candidate about possible experience missing from the resume'),
});
export type Analysis = z.infer<typeof Analysis>;

const TailoredEntry = z.object({
  id: z.string().describe('ID of the existing entry'),
  bullets: z.array(z.object({
    text: z.string(),
    sourceIds: z.array(z.string()).describe('IDs of the bullets or notes this is based on'),
  })),
});
export const Tailored = z.object({
  headline: z.string(),
  summary: z.string(),
  experience: z.array(TailoredEntry),
  projects: z.array(TailoredEntry),
  skills: z.array(z.object({ name: z.string(), items: z.array(z.string()) })),
});
export type Tailored = z.infer<typeof Tailored>;
