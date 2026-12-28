import { assignIds } from '../src/core/profile';
import type { Analysis, ImportedResume, Profile, Tailored } from '../src/core/schema';

export const imported: ImportedResume = {
  name: 'Zoë Tester', location: 'Testville', links: ['linkedin.com/in/ztester'], headline: 'Data Analyst', summary: 'Analyst who builds reports.',
  experience: [
    { title: 'Data Analyst', organization: 'Acme Corp', location: 'Remote', dates: 'Jan 2020 - Present', bullets: ['Built 12 dashboards in Tableau for finance', 'Helped automate reports with Python', 'Organised the office party'] },
    { title: 'Intern', organization: 'Beta LLC', location: '', dates: '2019', bullets: ['Cleaned data in Excel'] },
  ],
  projects: [], education: [{ title: 'BSc Statistics', organization: 'Test University', location: '', dates: '2019', bullets: [] }],
  skills: [{ name: 'Tools', items: ['Python', 'SQL', 'Tableau'] }], extras: [{ title: 'Languages', bullets: ['Spanish'] }],
};
export const profile: Profile = assignIds({
  headline: imported.headline, summary: imported.summary, contact: { name: imported.name, email: 'zoe@example.com', phone: '+1 555 010 9999', location: 'Testville', links: imported.links },
  experience: imported.experience.map((e) => ({ ...e, id: '', bullets: e.bullets.map((text) => ({ id: '', text })) })), projects: [],
  education: imported.education.map((e) => ({ ...e, id: '', bullets: [] })), skills: imported.skills.map((s) => ({ ...s, id: '' })),
  extras: [{ id: '', title: 'Languages', bullets: [{ id: '', text: 'Spanish' }] }], notes: [],
});
export const analysis: Analysis = {
  jobTitle: 'Senior Analyst', company: 'Gamma', keywords: ['Python', 'Kubernetes', 'SQL'], strengths: ['Reporting'], questions: ['Have you used Kubernetes?'],
  requirements: [
    { text: 'Python', category: 'technical_skill', importance: 'must', explanation: 'Used at Acme.', sourceIds: ['exp1.2'], status: 'met' },
    { text: 'Kubernetes', category: 'technical_skill', importance: 'must', explanation: 'Claimed without proof.', sourceIds: ['made-up'], status: 'met' },
    { text: 'Finance domain', category: 'domain_knowledge', importance: 'nice', explanation: 'Finance dashboards.', sourceIds: ['exp1.1'], status: 'partial' },
    { text: 'Work authorisation', category: 'logistics', importance: 'must', explanation: 'Not stated.', sourceIds: [], status: 'unknown' },
  ],
};
export const tailored: Tailored = {
  headline: 'Data Analyst', summary: 'Data analyst who builds finance dashboards and automates reports with Python.',
  experience: [
    { id: 'exp1', bullets: [
      { text: 'Helped automate financial workflow reports with Python', sourceIds: ['exp1.2'] },
      { text: 'Built 50 dashboards on Kubernetes', sourceIds: ['exp1.1'] },
    ] },
    { id: 'exp99', bullets: [{ text: 'Ran a made-up company', sourceIds: ['exp99.1'] }] },
  ],
  projects: [], skills: [{ name: 'Tools', items: ['SQL', 'Python', 'Kubernetes'] }],
};
