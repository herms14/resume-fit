import type { OutEntry, Resume } from '../core/draft';

export function pdfDefinition(r: Resume, size: 'A4' | 'LETTER') {
  const width = (size === 'A4' ? 595.28 : 612) - 100;
  const heading = (t: string) => ({
    stack: [
      { text: t.toUpperCase(), bold: true, fontSize: 11, margin: [0, 10, 0, 2] },
      { canvas: [{ type: 'line', x1: 0, y1: 0, x2: width, y2: 0, lineWidth: 0.5, lineColor: '#999999' }], margin: [0, 0, 0, 4] },
    ],
    headlineLevel: 1,
  });
  const list = (items: string[]) => (items.length ? [{ ul: items.map((text) => ({ text, margin: [0, 0, 0, 1.5] })) }] : []);
  const entry = (e: OutEntry) => [
    {
      stack: [
        { columns: [{ text: e.title, bold: true, width: '*' }, { text: e.dates, width: 'auto' }], columnGap: 10 },
        ...(e.organization || e.location ? [{ text: [e.organization, e.location].filter(Boolean).join(', '), italics: true }] : []),
      ],
      margin: [0, 4, 0, 2], headlineLevel: 2,
    },
    ...list(e.bullets),
  ];
  const section = (t: string, body: unknown[]) => (body.length ? [heading(t), ...body] : []);
  const c = r.contact;
  return {
    pageSize: size,
    pageMargins: [50, 45, 50, 45],
    info: { title: `${c.name} - Resume`, author: c.name },
    // Joined fi/fl letters are read as "fnance" by some resume parsers, so turn them off.
    defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.15, fontFeatures: { liga: false } },
    // Do not strand a heading or job title at the bottom of a page.
    pageBreakBefore: (node: { headlineLevel?: number; startPosition: { top: number; pageInnerHeight: number } }) =>
      !!node.headlineLevel && node.startPosition.top - 45 > node.startPosition.pageInnerHeight - (node.headlineLevel === 1 ? 70 : 45),
    content: [
      { text: c.name, fontSize: 18, bold: true, alignment: 'center' },
      ...(r.headline ? [{ text: r.headline, alignment: 'center' }] : []),
      { text: [c.location, c.phone, c.email, ...c.links].filter(Boolean).join(' | '), fontSize: 9, alignment: 'center' },
      ...section('Summary', r.summary ? [{ text: r.summary }] : []),
      ...section('Skills', r.skills.map((s) => ({ text: [...(s.name ? [{ text: `${s.name}: `, bold: true }] : []), s.items.join(', ')] }))),
      ...section('Experience', r.experience.flatMap(entry)),
      ...section('Projects', r.projects.flatMap(entry)),
      ...section('Education', r.education.flatMap(entry)),
      ...r.extras.flatMap((x) => section(x.title, list(x.bullets))),
    ],
  };
}

export async function toPdf(r: Resume, size: 'A4' | 'LETTER'): Promise<Blob> {
  const { default: pdfMake } = await import('pdfmake/build/pdfmake');
  const { default: fonts } = await import('pdfmake/build/vfs_fonts');
  pdfMake.addVirtualFileSystem(fonts);
  return pdfMake.createPdf(pdfDefinition(r, size)).getBlob();
}
