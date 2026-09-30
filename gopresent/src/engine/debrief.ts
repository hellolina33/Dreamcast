import { generateDefense } from './defense';
import { detectRemediations } from './remediation';
import { checkObjectives, computeGEI, deliveryStats, scoreFlight, transcriptBySlide, WEIGHTS } from './scoring';
import type { Debrief, DimensionScores, FlightPlan, FlightRecording } from './types';

const DIM_LABEL: Record<keyof DimensionScores, string> = {
  time: 'Time Fidelity',
  align: 'Objective Alignment',
  persuade: 'Persuasion Power',
  rhythm: 'Delivery Rhythm',
  gaze: 'Gaze Engagement',
};

export function dimensionLabel(k: keyof DimensionScores) {
  return DIM_LABEL[k];
}

/** Tier 1: everything computable on-device, instantly, with no network. */
export function buildLocalDebrief(plan: FlightPlan, rec: FlightRecording): Debrief {
  const dims = scoreFlight(plan, rec);
  const stats = deliveryStats(rec);
  const bySlide = transcriptBySlide(rec, plan.slides.length);
  const remediations = detectRemediations(rec.segments);
  const objectives = checkObjectives(plan.objectives, stats.transcript);
  const targetMs = plan.slides.reduce((a, s) => a + s.allocatedSec * 1000, 0);

  const ranked = (Object.keys(WEIGHTS) as (keyof DimensionScores)[])
    .filter((k) => dims[k] !== null)
    .sort((a, b) => (dims[b] as number) - (dims[a] as number));
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];

  const strengths: string[] = [];
  const risks: string[] = [];
  if (dims.time >= 80) strengths.push('Held the time budget. The room will trust your agenda.');
  if (stats.avgWpm >= 125 && stats.avgWpm <= 155) strengths.push(`Cadence at ${stats.avgWpm} WPM, in the executive range.`);
  if (stats.fillerPer100 < 1.5 && stats.words > 50) strengths.push('Near-zero filler words.');
  if (dims.persuade >= 70) strengths.push('Claims were mostly quantified and owned.');
  if (dims.gaze !== null && dims.gaze >= 75) strengths.push('Steady eye contact with the lens.');

  const overrun = rec.durationMs - targetMs;
  if (overrun > 0.1 * targetMs) risks.push(`Ran ${Math.round(overrun / 1000)}s over budget. Something has to be cut.`);
  if (stats.avgWpm > 160) risks.push(`Average pace ${stats.avgWpm} WPM. Rushing reads as nerves.`);
  if (stats.avgWpm > 0 && stats.avgWpm < 110) risks.push(`Average pace ${stats.avgWpm} WPM. Energy drops below ~110.`);
  const hedges = remediations.filter((r) => r.category === 'HEDGE_AND_UNCERTAINTY' || r.category === 'DEFENSIVE_APOLOGY').length;
  if (hedges) risks.push(`${hedges} hedged or apologetic statement${hedges > 1 ? 's' : ''} weakened your claims.`);
  const skipped = bySlide.map((t, i) => (t ? -1 : i)).filter((i) => i >= 0);
  if (skipped.length) risks.push(`No speech captured on slide ${skipped.map((i) => i + 1).join(', ')}.`);
  const missed = objectives.filter((o) => o.status === 'NOT_MET');
  if (missed.length) risks.push(`Objective not landed: "${missed[0].objective}".`);

  const summary = stats.words
    ? `Strongest dimension: ${DIM_LABEL[best]} (${dims[best]}). Focus next on ${DIM_LABEL[worst]} (${dims[worst]}). ` +
      `${stats.words} words in ${Math.round(rec.durationMs / 1000)}s at ${stats.avgWpm} WPM with ${stats.fillers} filler${stats.fillers === 1 ? '' : 's'}.`
    : 'No speech was captured, so delivery could not be assessed. Check your microphone and try an Audio-Only flight.';

  return {
    flightId: plan.flightId,
    gei: computeGEI(dims),
    dims,
    metrics: {
      words: stats.words,
      avgWpm: stats.avgWpm,
      fillerCount: stats.fillers,
      fillerPer100: Math.round(stats.fillerPer100 * 10) / 10,
      totalMs: rec.durationMs,
      targetMs,
    },
    slideVariance: plan.slides.map((s, i) => ({ index: i, headline: s.headline, allocatedMs: s.allocatedSec * 1000, actualMs: rec.slideMs[i] ?? 0 })),
    summary,
    strengths: strengths.slice(0, 4),
    risks: risks.slice(0, 5),
    objectives,
    remediations,
    defense: generateDefense(plan, bySlide),
    auditSource: 'local',
    defenseSource: 'local',
  };
}
