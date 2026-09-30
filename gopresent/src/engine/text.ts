const STOPWORDS = new Set(
  (
    'a an the and or but if then so of to in on at by for with from as is are was were be been being ' +
    'this that these those it its we our us you your they their i me my he she his her them there here ' +
    'will would can could should may might do does did done have has had not no yes than too very just ' +
    'also into over under about across per via vs what which who whom how why when where all any each ' +
    'more most less some such only own same other out up down off again further once'
  ).split(' '),
);

export function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%$'.-]/g, '').replace(/^[.'-]+|[.'-]+$/g, '');
}

export function tokenize(text: string): string[] {
  return text.split(/\s+/).map(normalizeWord).filter(Boolean);
}

export function contentWords(text: string): string[] {
  return tokenize(text).filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function wordCount(text: string): number {
  return tokenize(text).length;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Speech recognisers mangle word endings and numbers; tolerate small edits on longer words. */
export function fuzzyEqual(a: string, b: string): boolean {
  if (a === b) return true;
  const n = Math.max(a.length, b.length);
  if (n <= 3) return false;
  return levenshtein(a, b) <= (n >= 8 ? 2 : 1);
}

const NUMBER_WORDS =
  /\b(half|double|triple|twice|million|billion|thousand|hundred|percent|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/i;

/** True when the text carries a quantity, in digits or in words as a speech recogniser may write it. */
export const hasNumber = (s: string) => /\d/.test(s) || NUMBER_WORDS.test(s);

/** A leading list marker ("- ", "3. ", "2) "), never a number that starts the content itself. */
export const LIST_MARKER = /^\s*(?:[-•*▪◦]|\d{1,2}[.)](?=\s))\s*/;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(16).slice(2, 10)}`;
}
