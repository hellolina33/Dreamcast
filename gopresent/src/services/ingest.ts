import { parseTextDeck } from '../engine/parseText';
import type { SourceDeck, SourceSlide } from '../engine/types';

const MAX_SLIDES = 60;

/**
 * All parsing happens in the browser. The raw deck never leaves the device;
 * only extracted slide text is sent to the AI engine, and only when it is enabled.
 */
export async function ingestFile(file: File): Promise<SourceDeck> {
  const name = file.name.replace(/\.[^.]+$/, '');
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') return ingestPdf(file, name);
  if (ext === 'pptx') return ingestPptx(file, name);
  if (ext === 'ppt' || ext === 'key') throw new Error('Legacy .ppt and Keynote files are not supported. Export to PDF or .pptx and drop that instead.');
  if (ext === 'txt' || ext === 'md' || file.type.startsWith('text/')) {
    const deck = parseTextDeck(await file.text(), name);
    return { ...deck, title: name };
  }
  if (ext === 'html' || ext === 'htm') {
    const doc = new DOMParser().parseFromString(await file.text(), 'text/html');
    const sections = Array.from(doc.querySelectorAll('section, .slide'));
    const text = sections.length
      ? sections.map((s) => s.textContent?.trim().split('\n').map((l) => l.trim()).filter(Boolean).join('\n')).join('\n---\n')
      : doc.body.innerText;
    return { ...parseTextDeck(text, name), title: name };
  }
  throw new Error(`Unsupported file type ".${ext}". Use PDF, PPTX, Markdown or plain text.`);
}

async function ingestPdf(file: File, name: string): Promise<SourceDeck> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const slides: SourceSlide[] = [];

  for (let p = 1; p <= Math.min(doc.numPages, MAX_SLIDES); p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Group text runs into lines by y position, tracking font height to find the title.
    const lines = new Map<number, { text: string; h: number }>();
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 4) * 4;
      const prev = lines.get(y);
      const h = Math.abs(item.transform[3]);
      lines.set(y, { text: prev ? `${prev.text} ${item.str}` : item.str, h: Math.max(prev?.h ?? 0, h) });
    }
    const ordered = [...lines.entries()].sort((a, b) => b[0] - a[0]).map(([, v]) => ({ text: v.text.replace(/\s+/g, ' ').trim(), h: v.h }));
    const titleIdx = ordered.length ? ordered.reduce((bi, l, i) => (l.h > ordered[bi].h ? i : bi), 0) : -1;
    const title = titleIdx >= 0 ? ordered[titleIdx].text : `Slide ${p}`;
    const bullets = ordered.filter((_, i) => i !== titleIdx).map((l) => l.text.replace(/^[-•*▪◦]\s*/, '')).filter((t) => t.length > 1 && !/^\d{1,3}$/.test(t));

    const viewport = page.getViewport({ scale: 1 });
    const scale = 960 / viewport.width;
    const canvas = document.createElement('canvas');
    const vp = page.getViewport({ scale });
    canvas.width = vp.width;
    canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;

    slides.push({ index: p - 1, title, bullets: bullets.slice(0, 12), notes: '', image: canvas.toDataURL('image/jpeg', 0.82) });
  }
  if (!slides.length) throw new Error('That PDF has no pages.');
  return { title: name, kind: 'pdf', slides };
}

function paragraphs(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return Array.from(doc.getElementsByTagName('a:p'))
    .map((p) => Array.from(p.getElementsByTagName('a:t')).map((t) => t.textContent ?? '').join('').trim())
    .filter(Boolean);
}

async function ingestPptx(file: File, name: string): Promise<SourceDeck> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => Number(a.match(/\d+/g)!.pop()) - Number(b.match(/\d+/g)!.pop()));

  const slides: SourceSlide[] = [];
  for (const path of slidePaths.slice(0, MAX_SLIDES)) {
    const xml = await zip.file(path)!.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    // Prefer the title placeholder; fall back to the first paragraph.
    let title = '';
    for (const sp of Array.from(doc.getElementsByTagName('p:sp'))) {
      const ph = sp.getElementsByTagName('p:ph')[0];
      const type = ph?.getAttribute('type');
      if (type === 'title' || type === 'ctrTitle') {
        title = Array.from(sp.getElementsByTagName('a:t')).map((t) => t.textContent).join('').trim();
        break;
      }
    }
    const paras = paragraphs(xml);
    if (!title) title = paras[0] ?? `Slide ${slides.length + 1}`;
    const bullets = paras.filter((p) => p !== title);

    let notes = '';
    const relsPath = path.replace('slides/', 'slides/_rels/') + '.rels';
    const rels = await zip.file(relsPath)?.async('string');
    const notesTarget = rels?.match(/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/)?.[1];
    if (notesTarget) {
      const nxml = await zip.file(`ppt/notesSlides/${notesTarget}`)?.async('string');
      // Notes slides also carry the slide number placeholder; drop bare numbers.
      if (nxml) notes = paragraphs(nxml).filter((t) => !/^\d+$/.test(t)).join(' ');
    }
    slides.push({ index: slides.length, title, bullets, notes });
  }
  if (!slides.length) throw new Error('No slides found in that .pptx.');
  return { title: name, kind: 'pptx', slides };
}
