import { AlignmentType, BorderStyle, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TabStopType, TextRun } from 'docx';
import type { OutEntry, Resume } from '../core/draft';

const PAGE = { A4: { width: 11906, height: 16838 }, LETTER: { width: 12240, height: 15840 } };
const MARGIN = 1000;

/** Single column, real headings and no tables, so applicant tracking systems can parse it. */
export async function toDocx(r: Resume, size: 'A4' | 'LETTER'): Promise<Blob> {
  const right = PAGE[size].width - 2 * MARGIN;
  const heading = (t: string) => new Paragraph({
    heading: HeadingLevel.HEADING_1, keepNext: true,
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: '999999', space: 1 } },
    children: [new TextRun(t.toUpperCase())],
  });
  const bullet = (t: string) => new Paragraph({ numbering: { reference: 'bullets', level: 0 }, spacing: { after: 30 }, children: [new TextRun(t)] });
  const entry = (e: OutEntry) => [
    new Paragraph({
      keepNext: e.bullets.length > 0 || !!e.organization, spacing: { before: 100 }, tabStops: [{ type: TabStopType.RIGHT, position: right }],
      children: [new TextRun({ text: e.title, bold: true }), ...(e.dates ? [new TextRun(`\t${e.dates}`)] : [])],
    }),
    ...(e.organization || e.location ? [new Paragraph({
      keepNext: e.bullets.length > 0, spacing: { after: 40 },
      children: [new TextRun({ text: [e.organization, e.location].filter(Boolean).join(', '), italics: true })],
    })] : []),
    ...e.bullets.map(bullet),
  ];
  const section = (t: string, body: Paragraph[]) => (body.length ? [heading(t), ...body] : []);
  const c = r.contact;

  const doc = new Document({
    title: `${c.name} - Resume`, creator: c.name,
    numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 220 } } } }] }] },
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 21 } },
        title: { run: { font: 'Calibri', size: 36, bold: true }, paragraph: { alignment: AlignmentType.CENTER } },
        heading1: { run: { font: 'Calibri', size: 22, bold: true, color: '222222' }, paragraph: { spacing: { before: 220, after: 80 } } },
      },
    },
    sections: [{
      properties: { page: { size: PAGE[size], margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
      children: [
        new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(c.name)] }),
        ...(r.headline ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun(r.headline)] })] : []),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: [c.location, c.phone, c.email, ...c.links].filter(Boolean).join(' | '), size: 19 })] }),
        ...section('Summary', r.summary ? [new Paragraph(r.summary)] : []),
        ...section('Skills', r.skills.map((s) => new Paragraph({ children: [...(s.name ? [new TextRun({ text: `${s.name}: `, bold: true })] : []), new TextRun(s.items.join(', '))] }))),
        ...section('Experience', r.experience.flatMap(entry)),
        ...section('Projects', r.projects.flatMap(entry)),
        ...section('Education', r.education.flatMap(entry)),
        ...r.extras.flatMap((x) => section(x.title, x.bullets.map(bullet))),
      ],
    }],
  });
  return Packer.toBlob(doc);
}
