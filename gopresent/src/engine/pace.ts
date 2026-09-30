import { tokenize } from './text';

export type PaceState = 'IDLE' | 'SLOW' | 'OPTIMAL' | 'RUSHING' | 'CRITICAL';
export type TimeState = 'OK' | 'WARNING' | 'OVERRUN';

export const PACE_THRESHOLDS = { slow: 110, rushing: 160, critical: 185 };

/** Rolling words-per-minute over a sliding window of timestamped word counts. */
export class PaceMeter {
  private events: { t: number; n: number }[] = [];
  constructor(private windowMs = 15000) {}

  push(tMs: number, words: number) {
    if (words > 0) this.events.push({ t: tMs, n: words });
  }

  wpm(nowMs: number): number {
    const from = nowMs - this.windowMs;
    this.events = this.events.filter((e) => e.t >= from);
    if (!this.events.length) return 0;
    const words = this.events.reduce((a, e) => a + e.n, 0);
    // Use the span actually covered so the first seconds of speech don't read as 20 WPM.
    const span = Math.max(5000, nowMs - this.events[0].t);
    return Math.round((words / span) * 60000);
  }
}

export function classifyPace(wpm: number): PaceState {
  if (wpm === 0) return 'IDLE';
  if (wpm > PACE_THRESHOLDS.critical) return 'CRITICAL';
  if (wpm >= PACE_THRESHOLDS.rushing) return 'RUSHING';
  if (wpm < PACE_THRESHOLDS.slow) return 'SLOW';
  return 'OPTIMAL';
}

/**
 * Hysteresis so the peripheral glow only changes after a state has held for `holdMs`.
 * A single fast sentence should not flash the border.
 */
export class Debounced<T> {
  private candidate: T;
  private since = 0;
  constructor(public value: T, private holdMs = 3000) {
    this.candidate = value;
  }
  next(v: T, nowMs: number): T {
    if (v === this.value) {
      this.candidate = v;
      return this.value;
    }
    if (v !== this.candidate) {
      this.candidate = v;
      this.since = nowMs;
    } else if (nowMs - this.since >= this.holdMs) {
      this.value = v;
    }
    return this.value;
  }
}

export function classifyTime(elapsedMs: number, budgetMs: number): TimeState {
  if (elapsedMs > budgetMs) return 'OVERRUN';
  if (elapsedMs >= budgetMs * 0.85) return 'WARNING';
  return 'OK';
}

// "like" and "so" are only fillers in some positions; count the unambiguous forms.
const FILLER_PATTERNS: RegExp[] = [
  /\b(um+|uh+|erm+|er|ah+|hmm+)\b/gi,
  /\byou know\b/gi,
  /\bi mean\b/gi,
  /\b(basically|literally|actually)\b/gi,
  /\bsort of\b/gi,
  /\bkind of\b/gi,
  /(^|[,.]\s*)like,/gi,
  /,\s*like\s/gi,
];

export function findFillers(text: string): string[] {
  const hits: string[] = [];
  for (const re of FILLER_PATTERNS) {
    for (const m of text.matchAll(re)) hits.push(m[0].replace(/[,.\s]/g, ' ').trim().toLowerCase());
  }
  return hits;
}

export function countWords(text: string): number {
  return tokenize(text).length;
}
