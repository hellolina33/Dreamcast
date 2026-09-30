import type { AuditRequest, AuditResponse, DefenseResponse, ScriptRequest, ScriptResponse } from '../engine/aiContract';
import { computeGEI, deliveryStats, transcriptBySlide } from '../engine/scoring';
import type { Debrief, FlightPlan, FlightRecording, SourceDeck } from '../engine/types';

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`${path} → ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAi(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch('/api/health', { signal: ctrl.signal });
    return res.ok && Boolean(((await res.json()) as { ai?: boolean }).ai);
  } catch {
    return false;
  }
}

/** Upgrades a locally-built plan with AI scripts. Timing stays local and deterministic. */
export async function enrichPlan(plan: FlightPlan, deck: SourceDeck): Promise<FlightPlan> {
  const req: ScriptRequest = {
    deckTitle: plan.deckTitle,
    audience: plan.audience,
    pillar: plan.pillar,
    depth: plan.depth,
    scriptMode: plan.scriptMode,
    slides: deck.slides.map((s, i) => ({ index: i, title: s.title, bullets: s.bullets, notes: s.notes, allocatedSec: plan.slides[i].allocatedSec })),
  };
  const ai = await post<ScriptResponse>('/api/coach/script', req, 90_000);
  const byIndex = new Map(ai.slides.map((s) => [s.index, s]));
  return {
    ...plan,
    slides: plan.slides.map((s) => {
      const a = byIndex.get(s.index);
      return a && a.script.trim() ? { ...s, script: a.script, talkingPoints: a.talkingPoints.length ? a.talkingPoints : s.talkingPoints, hook: a.hook || s.hook } : s;
    }),
    flightChecks: ai.flightChecks.length ? ai.flightChecks : plan.flightChecks,
    source: 'ai',
  };
}

function auditRequest(plan: FlightPlan, rec: FlightRecording): AuditRequest {
  const stats = deliveryStats(rec);
  const bySlide = transcriptBySlide(rec, plan.slides.length);
  return {
    audience: plan.audience,
    objectives: plan.objectives,
    slides: plan.slides.map((s, i) => ({ index: i, headline: s.headline, talkingPoints: s.talkingPoints, spoken: bySlide[i] })),
    metrics: {
      avgWpm: stats.avgWpm,
      fillerCount: stats.fillers,
      totalSec: Math.round(rec.durationMs / 1000),
      targetSec: plan.slides.reduce((a, s) => a + s.allocatedSec, 0),
    },
  };
}

/**
 * Tier 2 and 3 of the staggered debrief. Each call hydrates its own section as it lands;
 * on failure the Tier 1 on-device results simply stay in place.
 */
export function hydrateDebrief(plan: FlightPlan, rec: FlightRecording, onUpdate: (patch: (d: Debrief) => Debrief) => void) {
  const req = auditRequest(plan, rec);
  const segTime = (slideIndex: number) => rec.segments.find((s) => s.slideIndex === slideIndex)?.tMs ?? 0;

  const audit = post<AuditResponse>('/api/coach/audit', req, 90_000).then((a) =>
    onUpdate((d) => {
      const dims = { ...d.dims, align: Math.round(a.objectiveAlignment), persuade: Math.round(a.persuasion) };
      return {
        ...d,
        dims,
        gei: computeGEI(dims),
        summary: a.summary,
        strengths: a.strengths.length ? a.strengths : d.strengths,
        risks: a.risks.length ? a.risks : d.risks,
        objectives: a.objectives.length ? a.objectives : d.objectives,
        remediations: a.remediations.length
          ? a.remediations.map((r, i) => ({ ...r, id: `rem_${String(i + 1).padStart(2, '0')}`, tMs: segTime(r.slideIndex) }))
          : d.remediations,
        auditSource: 'ai',
      };
    }),
  );

  const defense = post<DefenseResponse>('/api/coach/defense', req, 90_000).then((r) =>
    onUpdate((d) =>
      r.questions.length
        ? { ...d, defense: r.questions.slice(0, 10).map((q, i) => ({ ...q, id: `q${String(i + 1).padStart(2, '0')}` })), defenseSource: 'ai' }
        : d,
    ),
  );

  return Promise.allSettled([audit, defense]);
}
