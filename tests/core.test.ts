import { describe, expect, it } from 'vitest';
import { assignIds, profileForAI, redactContact } from '../src/core/profile';
import { competencies, score, verifyEvidence } from '../src/core/score';
import { checkClaims, hasTerm } from '../src/core/guard';
import { assemble, buildDraft, skillsToText, textToSkills } from '../src/core/draft';
import { analysis, profile, tailored } from './sample';

describe('contact redaction', () => {
  it.each(['+1 (555) 010-9999', '555-010-9999', '0917 555 0199', '+63 917 555 0199'])('removes %s', (phone) => {
    const r = redactContact(`Zoe\nzoe.t@example.co.uk | ${phone}\nWork 2019 - 2023`);
    expect(r.phone).toBe(phone);
    expect(r.email).toBe('zoe.t@example.co.uk');
    expect(r.redacted).toBe('Zoe\n[email] | [phone]\nWork 2019 - 2023');
  });
  it('does not mistake dates for a phone number', () => {
    expect(redactContact('2015 - 2019 2020 - 2023').phone).toBe('');
  });
  it('never includes contact details in AI input', () => {
    expect(JSON.stringify(profileForAI(profile))).not.toMatch(/zoe@|555|ztester/);
  });
});

describe('scoring', () => {
  const v = verifyEvidence(analysis, profile);
  it('downgrades claims with no real evidence', () => expect(v.requirements[1]!.status).toBe('missing'));
  it('weights must-haves and skips unknowns', () => {
    expect(score(v.requirements)).toBe(50); // (3 + 0 + 0.5) / 7
    expect(competencies(v.requirements).find((c) => c.category === 'logistics')!.score).toBeNull();
    expect(score([])).toBeNull();
  });
});

describe('claim checks', () => {
  it('distinguishes similar terms', () => {
    expect(hasTerm('C++ and Java', 'C')).toBe(false);
    expect(hasTerm('JavaScript', 'Java')).toBe(false);
    expect(hasTerm('Uses C#, SQL.', 'c#')).toBe(true);
  });
  it('flags new numbers, tools and missing sources', () => {
    const opts = { sourceIds: ['exp1.1'], keywords: ['machine learning'] };
    expect(checkClaims('Built 12 Tableau dashboards for finance', profile, opts)).toEqual([]);
    expect(checkClaims('Built 1,200 dashboards', profile, opts)[0]).toContain('1200');
    expect(checkClaims('Built dashboards in Looker', profile, opts)[0]).toContain('Looker');
    expect(checkClaims('Applied machine learning', profile, opts)[0]).toContain('machine learning');
    expect(checkClaims('Automated reports with Python', profile, { sourceIds: ['exp1.2'] })[0]).toContain('overstate');
    expect(checkClaims('Did things', profile, { sourceIds: ['nope'] })[0]).toContain('Not linked');
  });
  it('does not treat the question in a saved answer as evidence', () => {
    const p = assignIds({ ...profile, notes: [{ id: '', text: 'No (in answer to: Have you used Kubernetes (K8s)?)' }] });
    expect(checkClaims('Ran Kubernetes', p, { sourceIds: ['note.1'] })[0]).toContain('Kubernetes');
  });
});

describe('draft', () => {
  const d = buildDraft(profile, tailored, analysis.keywords);
  const r = assemble(profile, d);
  it('switches off unsupported claims and restores the original', () => {
    expect(d.experience[0]!.bullets.map((b) => b.accepted)).toEqual([true, false]);
    expect(r.experience[0]!.bullets).toEqual(['Helped automate financial workflow reports with Python', 'Built 12 dashboards in Tableau for finance']);
  });
  it('keeps every job and ignores invented ones', () => {
    expect(r.experience.map((e) => e.organization)).toEqual(['Acme Corp', 'Beta LLC']);
    expect(r.experience[1]!.bullets).toEqual(['Cleaned data in Excel']);
    expect(JSON.stringify(r)).not.toMatch(/made-up|Kubernetes/);
  });
  it('drops invented skills', () => expect(d.rejectedSkills).toEqual(['Kubernetes']));
  it('round-trips skills text', () => {
    const s = [{ name: 'Tools', items: ['A', 'B'] }, { name: '', items: ['C'] }];
    expect(textToSkills(skillsToText(s))).toEqual(s);
  });
});
