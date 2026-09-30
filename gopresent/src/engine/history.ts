import type { Debrief, FlightPlan, HistoryEntry, PracticeMode } from './types';

const KEY = 'gopresent.history.v1';

// History is employee-owned and stays in this browser unless the user exports it.
export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveFlight(plan: FlightPlan, mode: PracticeMode, d: Debrief): HistoryEntry[] {
  const entry: HistoryEntry = {
    flightId: plan.flightId,
    at: Date.now(),
    deckTitle: plan.deckTitle,
    audience: plan.audience,
    mode,
    gei: d.gei,
    dims: d.dims,
    avgWpm: d.metrics.avgWpm,
    fillerPer100: d.metrics.fillerPer100,
  };
  const next = [...loadHistory().filter((h) => h.flightId !== entry.flightId), entry].slice(-100);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: history is a convenience, never a requirement */
  }
  return next;
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
