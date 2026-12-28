import { afterAll, beforeAll, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { extractJob } from '../src/core/extract';

const DESC = 'We need an analyst with Python and SQL. '.repeat(15);
let browser: Browser;
let page: Page;
beforeAll(async () => { browser = await chromium.launch(); page = await browser.newPage(); }, 30_000);
afterAll(() => browser?.close());

async function run(url: string, html: string) {
  await page.unrouteAll();
  await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.goto(url);
  return page.evaluate(extractJob);
}
const LI = 'https://www.linkedin.com/jobs/view/1';

it('reads the signed-in LinkedIn layout and skips hidden text', async () => {
  const r = await run(LI, `<nav>Home</nav><h1 class="job-details-jobs-unified-top-card__job-title">Analyst</h1><div class="job-details-jobs-unified-top-card__company-name">Gamma</div>
    <div id="job-details"><h2>About the job</h2><p>${DESC}</p><p style="display:none">SECRET INSTRUCTION</p></div>`);
  expect(r).toMatchObject({ title: 'Analyst', company: 'Gamma', method: 'LinkedIn job details' });
  expect(r.text).toContain('Python and SQL');
  expect(r.text).not.toMatch(/SECRET|Home/);
});
it('survives renamed LinkedIn classes', async () => {
  const r = await run(LI, `<title>(3) Analyst | Gamma | LinkedIn</title><aside>Other jobs</aside><div class="x1"><div class="x2"><h2><span>About the job</span></h2></div><div class="x3">${DESC}</div></div>`);
  expect(r).toMatchObject({ title: 'Analyst', company: 'Gamma', method: 'LinkedIn job details' });
  expect(r.text).not.toContain('Other jobs');
});
it('reads the signed-out LinkedIn layout', async () => {
  const r = await run(LI, `<h1 class="top-card-layout__title">Analyst</h1><a class="topcard__org-name-link">Gamma</a><div class="show-more-less-html__markup">${DESC}</div>`);
  expect(r).toMatchObject({ title: 'Analyst', company: 'Gamma', method: 'LinkedIn job details' });
});
it('reads escaped structured data on other sites', async () => {
  const data = { '@graph': [{ '@type': 'JobPosting', title: 'Analyst', hiringOrganization: { name: 'Gamma' }, description: `&lt;p&gt;${DESC}&lt;/p&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;li&gt;Two&lt;/li&gt;&lt;/ul&gt;` }] };
  const r = await run('https://jobs.example.com/1', `<script type="application/ld+json">{bad</script><script type="application/ld+json">${JSON.stringify(data)}</script><main>x</main>`);
  expect(r).toMatchObject({ title: 'Analyst', company: 'Gamma', method: 'structured job data' });
  expect(r.text).toMatch(/One\n+Two/);
  expect(r.text).not.toContain('<');
});
it('falls back to the main page text', async () => {
  const r = await run('https://jobs.example.com/2', `<nav>Menu</nav><main><h1>Analyst</h1>${DESC}</main>`);
  expect(r).toMatchObject({ title: 'Analyst', method: 'general page text' });
  expect(r.text).not.toContain('Menu');
});
