import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { chromium, type BrowserContext, type Page } from 'playwright';
import mammoth from 'mammoth';
import { analysis, imported, tailored } from './sample';

// Drives the built extension (npm run build first) with LinkedIn and OpenAI faked.
const EXT = resolve('.output/chrome-mv3');
const replies: Record<string, unknown> = { resume: imported, fit_analysis: analysis, tailored_resume: tailored };
const sent: any[] = [];
const problems: string[] = [];
let ctx: BrowserContext;
let dir: string;
let page: Page;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'resume-fit-'));
  ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  ctx.setDefaultTimeout(8000);
  await ctx.route('https://www.linkedin.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<title>Senior Analyst | Gamma | LinkedIn</title><div id="job-details">About the job ${'Needs Python and Kubernetes. '.repeat(20)}</div>` }));
  await ctx.route('https://api.openai.com/**', async (r) => {
    if (r.request().url().includes('/models/')) return r.fulfill({ json: { id: 'gpt-6.2-sol', object: 'model' } });
    const body = r.request().postDataJSON();
    sent.push(body);
    await r.fulfill({ json: { id: 'r1', object: 'response', status: 'completed', output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(replies[body.text.format.name]), annotations: [] }] }] } });
  });
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  const li = await ctx.newPage();
  await li.goto('https://www.linkedin.com/jobs/view/1');
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.linkedin.com/*' }))[0]!.id);
  page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.setViewportSize({ width: 400, height: 900 });
  await page.goto(`chrome-extension://${new URL(sw.url()).host}/sidepanel.html?tabId=${tabId}`);
}, 40_000);
afterAll(async () => { await ctx?.close(); if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });

const button = (name: string) => page.getByRole('button', { name, exact: true });
async function download(name: string) {
  const [d] = await Promise.all([page.waitForEvent('download'), button(name).click()]);
  const path = join(dir, d.suggestedFilename());
  await d.saveAs(path);
  return path;
}

it('goes from setup to exported files', async () => {
  await page.getByLabel('OpenAI API key').fill('sk-test');
  await button('Save').click();
  await page.getByText('Your key works').waitFor();

  await button('My profile').click();
  await page.getByLabel('Or paste it').fill(`Zoë Tester\nzoe@example.com +1 555 010 9999\n${'Data Analyst at Acme Corp. '.repeat(6)}`);
  await button('Import pasted text').click();
  await page.getByText('Imported.').waitFor();
  expect(await page.getByLabel('Email').inputValue()).toBe('zoe@example.com');

  await button('Job').click();
  await button('Read job from this page').click();
  await page.getByText('Read from LinkedIn job details').waitFor();
  await page.screenshot({ path: 'test-results/1-job.png' });
  await button('Rate my fit').click();
  await page.locator('.score').waitFor();
  expect(await page.locator('.score').textContent()).toBe('50%');
  await page.screenshot({ path: 'test-results/2-fit.png', fullPage: true });

  await button('Tailor my resume').click();
  await page.getByText('Tailored for Gamma').waitFor();
  await page.screenshot({ path: 'test-results/3-tailored.png', fullPage: true });

  const docx = await download('Download Word');
  const pdf = await download('Download PDF');
  expect(docx).toContain('Zoë Tester - Gamma - Senior Analyst.docx');
  const word = (await mammoth.extractRawText({ buffer: await readFile(docx) })).value;
  for (const s of ['Zoë Tester', 'zoe@example.com', 'Acme Corp', 'Helped automate financial workflow', 'Built 12 dashboards', 'BSc Statistics', 'Spanish']) expect(word).toContain(s);
  expect(word).not.toContain('Kubernetes');

  // Import the exported PDF: proves its text is machine-readable and that PDF import works.
  await button('My profile').click();
  await page.getByText('Replace by importing').click();
  await page.locator('input[type=file]').setInputFiles(pdf);
  await expect.poll(() => sent.length, { timeout: 8000 }).toBe(4);
  const text: string = sent[3].input;
  for (const s of ['Zoë Tester', '[email]', '[phone]', 'Acme Corp', 'Helped automate financial workflow reports with Python', 'Built 12 dashboards']) expect(text).toContain(s);

  for (const body of sent) {
    expect(JSON.stringify(body)).not.toMatch(/zoe@example|010 9999/);
    expect(body).toMatchObject({ store: false, model: 'gpt-6.2-sol', text: { format: { strict: true } } });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(problems).toEqual([]);

  // Keep copies to look at.
  const { copyFile } = await import('node:fs/promises');
  await copyFile(pdf, 'test-results/sample.pdf');
  await copyFile(docx, 'test-results/sample.docx');
}, 50_000);
