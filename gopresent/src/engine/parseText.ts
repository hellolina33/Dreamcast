import type { SourceDeck, SourceSlide } from './types';

const BULLET = /^\s*([-•*▪◦]|\d+[.)])\s+/;

/**
 * Parses pasted notes or a markdown outline into slides.
 *   - "---" lines or "# Heading" lines start a new slide
 *   - otherwise blank-line separated blocks are slides
 *   - lines starting with "Notes:" or ">" are speaker notes
 */
export function parseTextDeck(text: string, title = 'Pasted outline'): SourceDeck {
  const lines = text.replace(/\r/g, '').split('\n');
  const hasHeadings = lines.some((l) => /^#{1,3}\s+\S/.test(l));
  const hasRules = lines.some((l) => /^\s*-{3,}\s*$/.test(l));

  const blocks: string[][] = [];
  let cur: string[] = [];
  const flush = () => {
    if (cur.some((l) => l.trim())) blocks.push(cur);
    cur = [];
  };
  for (const line of lines) {
    if (/^\s*-{3,}\s*$/.test(line)) {
      flush();
      continue;
    }
    if (hasHeadings && /^#{1,3}\s+\S/.test(line)) flush();
    else if (!hasHeadings && !hasRules && !line.trim()) {
      flush();
      continue;
    }
    cur.push(line);
  }
  flush();

  const slides: SourceSlide[] = blocks.map((block, index) => {
    const content = block.map((l) => l.trim()).filter(Boolean);
    const titleLine = content[0].replace(/^#{1,3}\s+/, '').replace(BULLET, '');
    const bullets: string[] = [];
    const notes: string[] = [];
    let inNotes = false;
    for (const l of content.slice(1)) {
      if (/^notes?:/i.test(l)) {
        inNotes = true;
        const rest = l.replace(/^notes?:\s*/i, '');
        if (rest) notes.push(rest);
      } else if (l.startsWith('>')) notes.push(l.replace(/^>\s*/, ''));
      else if (inNotes) notes.push(l);
      else bullets.push(l.replace(BULLET, ''));
    }
    return { index, title: titleLine, bullets, notes: notes.join(' ') };
  });

  const deckTitle = slides[0]?.title ?? title;
  return { title: deckTitle, kind: 'text', slides };
}
