import { findFillers } from './pace';
import { keywordsFor, TARGET_WPM } from './plan';
import { isHedged } from './remediation';
import { clamp01, contentWords, hasNumber, splitSentences, tokenize } from './text';
import type { DimensionScores, FlightPlan, FlightRecording, GazeSample, ObjectiveCheck } from './types';

export const WEIGHTS = { time: 0.2, align: 0.25, persuade: 0.25, rhythm: 0.15, gaze: 0.15 } as const;

/**
 * Time Fidelity.
 *   D_macro = |T_actual − T_target| / T_target, weighted α = 2 when over, 1 when under
 *   D_micro = mean_i min(1, |t_i − t_i,target| / t_i,target)
 *   S_time  = 100 · clamp01(1 − α·D_macro − β·D_micro),  β = 0.5
 */
export function scoreTime(actualMs: number[], targetMs: number[]): number {
  const T = actualMs.reduce((a, b) => a + b, 0);
  const Tt = targetMs.reduce((a, b) => a + b, 0) || 1;
  const macro = Math.abs(T - Tt) / Tt;
  const alpha = T > Tt ? 2 : 1;
  const micro =
    targetMs.reduce((acc, t, i) => acc + Math.min(1, Math.abs((actualMs[i] ?? 0) - t) / (t || 1)), 0) /
    Math.max(1, targetMs.length);
  return Math.round(100 * clamp01(1 - alpha * macro - 0.5 * micro));
}

/**
 * Delivery Rhythm.
 *   V = clamp01(1 − γ·|mean WPM − 140| / 140),  γ = 1.5
 *   R = 1 − min(1, CV of WPM samples)          (cadence stability)
 *   F = clamp01(1 − fillers per 100 words / δ), δ = 8
 *   S_rhythm = 100 · (0.45·V + 0.20·R + 0.35·F)
 */
export function scoreRhythm(meanWpm: number, wpmSamples: number[], fillersPer100: number): number {
  const V = clamp01(1 - (1.5 * Math.abs(meanWpm - TARGET_WPM)) / TARGET_WPM);
  const active = wpmSamples.filter((w) => w > 0);
  let R = 1;
  if (active.length > 2) {
    const mu = active.reduce((a, b) => a + b, 0) / active.length;
    const sd = Math.sqrt(active.reduce((a, b) => a + (b - mu) ** 2, 0) / active.length);
    R = 1 - Math.min(1, sd / (mu || 1));
  }
  const F = clamp01(1 - fillersPer100 / 8);
  return Math.round(100 * (0.45 * V + 0.2 * R + 0.35 * F));
}

/**
 * Gaze Engagement.
 *   A = share of samples with |yaw| ≤ 10° and |pitch| ≤ 10°
 *   P = 0.01 · max(0, gaze flips per minute − 10)   (darting penalty)
 *   S_gaze = 100 · clamp01(A − P)
 */
export function scoreGaze(samples: GazeSample[]): number | null {
  if (samples.length < 5) return null;
  const aligned = samples.filter((s) => s.aligned).length / samples.length;
  let flips = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i].aligned !== samples[i - 1].aligned) flips++;
  const minutes = Math.max(1 / 60, (samples[samples.length - 1].tMs - samples[0].tMs) / 60000);
  const penalty = 0.01 * Math.max(0, flips / minutes - 10);
  return Math.round(100 * clamp01(aligned - penalty));
}

/**
 * Persuasion Power, from sentence classes in the transcript.
 *   q = share of quantified sentences, a = share of assertive sentences, h = share hedged
 *   S_persuade = 100 · clamp01(0.35 + 0.6·q + 0.25·a − 0.9·h)
 */
export function scorePersuasion(transcript: string): number {
  const sentences = splitSentences(transcript).filter((s) => s.split(/\s+/).length >= 4);
  if (!sentences.length) return 0;
  const n = sentences.length;
  const q = sentences.filter(hasNumber).length / n;
  const h = sentences.filter(isHedged).length / n;
  const a =
    sentences.filter((s) => /\b(will|we recommend|i recommend|delivers?|drives?|cuts?|saves?|we need|decision|approve)\b/i.test(s) && !isHedged(s))
      .length / n;
  return Math.round(100 * clamp01(0.35 + 0.6 * q + 0.25 * a - 0.9 * h));
}

/** Share of a talking point's keywords that were actually spoken. */
export function coverage(point: string, spoken: string): number {
  const kws = keywordsFor(point);
  if (!kws.length) return 1;
  const said = new Set(contentWords(spoken));
  return kws.filter((k) => said.has(k)).length / kws.length;
}

/**
 * Objective Alignment: mean talking-point coverage per slide; a skipped slide scores 0.
 * (The AI engine can replace keyword coverage with semantic judgement.)
 */
export function scoreAlignment(plan: FlightPlan, spokenBySlide: string[]): number {
  const perSlide = plan.slides.map((s, i) => {
    const spoken = spokenBySlide[i] ?? '';
    if (!tokenize(spoken).length) return 0;
    if (!s.talkingPoints.length) return 1;
    return s.talkingPoints.reduce((acc, p) => acc + Math.min(1, coverage(p, spoken) / 0.6), 0) / s.talkingPoints.length;
  });
  return Math.round((100 * perSlide.reduce((a, b) => a + b, 0)) / Math.max(1, perSlide.length));
}

export function checkObjectives(objectives: string[], transcript: string): ObjectiveCheck[] {
  return objectives.map((objective) => {
    const c = coverage(objective, transcript);
    return { objective, status: c >= 0.6 ? 'MET' : c >= 0.3 ? 'PARTIAL' : 'NOT_MET' };
  });
}

/** GEI = Σ w_k·S_k / Σ w_k over the dimensions that were measured. */
export function computeGEI(d: DimensionScores): number {
  let num = 0;
  let den = 0;
  for (const k of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) {
    const v = d[k];
    if (v === null) continue;
    num += WEIGHTS[k] * v;
    den += WEIGHTS[k];
  }
  return Math.round(num / (den || 1));
}

export function transcriptBySlide(rec: FlightRecording, slideCount: number): string[] {
  const out = Array.from({ length: slideCount }, () => '');
  for (const s of rec.segments) out[s.slideIndex] = `${out[s.slideIndex]} ${s.text}`.trim();
  return out;
}

export function deliveryStats(rec: FlightRecording) {
  const transcript = rec.segments.map((s) => s.text).join(' ');
  const words = tokenize(transcript).length;
  const fillers = findFillers(transcript).length;
  const minutes = rec.durationMs / 60000;
  return {
    transcript,
    words,
    fillers,
    fillerPer100: words ? (fillers / words) * 100 : 0,
    avgWpm: minutes > 0 ? Math.round(words / minutes) : 0,
  };
}

export function scoreFlight(plan: FlightPlan, rec: FlightRecording): DimensionScores {
  const stats = deliveryStats(rec);
  const bySlide = transcriptBySlide(rec, plan.slides.length);
  return {
    time: scoreTime(rec.slideMs, plan.slides.map((s) => s.allocatedSec * 1000)),
    align: scoreAlignment(plan, bySlide),
    persuade: scorePersuasion(stats.transcript),
    rhythm: stats.words ? scoreRhythm(stats.avgWpm, rec.wpmSeries.map((w) => w.wpm), stats.fillerPer100) : 0,
    gaze: rec.gaze ? scoreGaze(rec.gaze) : null,
  };
}
