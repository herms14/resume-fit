export interface ExtractedJob { title: string; company: string; text: string; url: string; method: string }

/**
 * Runs inside the job page through chrome.scripting.executeScript, so it must be
 * fully self-contained: no imports and no references to anything outside it.
 */
export function extractJob(): ExtractedJob {
  const MAX = 40_000;
  const clean = (s: string | null | undefined) =>
    (s ?? '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  // innerText skips content hidden with CSS, which matters for planted text.
  const textOf = (el: Element | null) => clean((el as HTMLElement | null)?.innerText);
  const first = (selectors: string[], min = 1) => {
    for (const s of selectors) {
      for (const el of document.querySelectorAll(s)) {
        const t = textOf(el);
        if (t.length >= min) return t;
      }
    }
    return '';
  };
  const result = (method: string, text: string, title = '', company = ''): ExtractedJob => ({
    title: title.split('\n')[0] ?? '', company: company.split('\n')[0] ?? '', text: text.slice(0, MAX), url: location.href, method,
  });

  const selected = clean(window.getSelection()?.toString());
  if (selected.length > 200) return result('your selected text', selected, first(['h1']));

  if (location.hostname.endsWith('linkedin.com')) {
    let title = first([
      '.job-details-jobs-unified-top-card__job-title', '.jobs-unified-top-card__job-title',
      '.top-card-layout__title', '.topcard__title',
    ]);
    let company = first([
      '.job-details-jobs-unified-top-card__company-name', '.jobs-unified-top-card__company-name',
      '.topcard__org-name-link', '.top-card-layout__second-subline a',
    ]);
    let text = first(['#job-details', '.jobs-description__content', '.jobs-box__html-content', '.show-more-less-html__markup', '.description__text'], 200);
    if (!text) {
      // LinkedIn renames its classes often; the visible heading is steadier.
      const heading = [...document.querySelectorAll('h1,h2,h3,h4,span,p,div')]
        .find((h) => h.childElementCount <= 1 && /^about the job$/i.test(clean(h.textContent)));
      let node = heading?.parentElement ?? null;
      while (node && node !== document.body && textOf(node).length < 400) node = node.parentElement;
      if (node && node !== document.body) text = textOf(node);
    }
    if (!title || !company) {
      // Tab title is "Job title | Company | LinkedIn", sometimes with "(3) " in front.
      const parts = document.title.replace(/^\(\d+\+?\)\s*/, '').split(' | ');
      if (parts.length >= 3) {
        title ||= parts[0] ?? '';
        company ||= parts[1] ?? '';
      }
    }
    if (text) return result('LinkedIn job details', text, title, company);
  }

  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.textContent ?? '');
      const list = [data, ...(Array.isArray(data) ? data : []), ...(data?.['@graph'] ?? [])];
      const job = list.find((x) => [x?.['@type']].flat().includes('JobPosting'));
      if (job?.description) {
        const html = String(job.description).replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '$&\n');
        // Twice, because some sites store the HTML entity-escaped.
        let text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
        if (/<\w+[^>]*>/.test(text)) text = new DOMParser().parseFromString(text.replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '$&\n'), 'text/html').body.textContent ?? '';
        if (clean(text).length > 200) return result('structured job data', clean(text), String(job.title ?? ''), String(job.hiringOrganization?.name ?? ''));
      }
    } catch { /* malformed JSON-LD: try the next block */ }
  }

  const main = first(['main', 'article', '[role="main"]'], 400) || textOf(document.body);
  return result('general page text', main, first(['h1']));
}
