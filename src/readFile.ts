/** Turn an uploaded resume into plain text, entirely on this computer. */
export async function readResumeFile(file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  let text = '';
  if (ext === 'txt' || ext === 'md') text = await file.text();
  else if (ext === 'docx') {
    const { default: mammoth } = await import('mammoth');
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  } else if (ext === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      text += content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join('') + '\n';
    }
  } else throw new Error('Please choose a PDF, DOCX or TXT file. Older .doc files need to be saved as .docx first.');
  if (text.trim().length < 100) throw new Error('No readable text was found. If this is a scanned PDF, upload a Word version or paste the text.');
  return text;
}
