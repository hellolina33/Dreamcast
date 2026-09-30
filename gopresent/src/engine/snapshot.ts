import { AUDIENCES } from './audiences';
import { dimensionLabel } from './debrief';
import { formatClock } from './text';
import type { Debrief, DimensionScores, FlightPlan } from './types';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * A self-contained, one-page summary the speaker chooses to send to a mentor.
 * Nothing is uploaded: it is a local file with only what is shown here.
 */
export function snapshotHtml(plan: FlightPlan, d: Debrief): string {
  const dims = (Object.keys(d.dims) as (keyof DimensionScores)[]).filter((k) => d.dims[k] !== null);
  const rem = d.remediations[0];
  const qs = d.defense.slice(0, 2);
  const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>GoPresent snapshot: ${esc(plan.deckTitle)}</title>
<style>
body{font-family:Inter,system-ui,sans-serif;background:#F9F8F6;color:#0b0b0b;margin:0;padding:24px}
.w{max-width:760px;margin:auto}.c{background:#fff;border:3px solid #000;box-shadow:4px 4px 0 #000;padding:18px;margin:0 0 18px}
h1{margin:0 0 4px;font-size:26px}h2{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#00A9DC;margin:0 0 10px}
.g{font-size:56px;font-weight:900;line-height:1}.m{color:#555;font-size:13px}table{width:100%;border-collapse:collapse}
td{padding:6px 0;border-bottom:1px solid #eee;font-size:14px}td:last-child{text-align:right;font-weight:700;font-family:ui-monospace,monospace}
.s{background:#fff4f4;border-left:4px solid #FF2938;padding:8px 10px;margin:6px 0}.e{background:#f1fbf4;border-left:4px solid #0DB14B;padding:8px 10px;margin:6px 0}
.q{margin:10px 0}.q b{display:block}
</style></head><body><div class="w">
<div class="c"><h1>${esc(plan.deckTitle)}</h1><div class="m">Rehearsal for ${esc(AUDIENCES[plan.audience].label)} · ${date} · ${formatClock(d.metrics.totalMs)} of ${formatClock(d.metrics.targetMs)} · ${d.metrics.avgWpm} WPM</div></div>
<div class="c"><h2>Global Executive Index</h2><div class="g">${d.gei}<span style="font-size:20px;color:#999">/100</span></div>
<table>${dims.map((k) => `<tr><td>${dimensionLabel(k)}</td><td>${d.dims[k]}</td></tr>`).join('')}</table>
<p>${esc(d.summary)}</p></div>
${rem ? `<div class="c"><h2>Biggest phrasing upgrade</h2><div class="s">“${esc(rem.spoken)}”</div><div class="e">${esc(rem.executive)}</div><div class="m">${esc(rem.rationale)}</div></div>` : ''}
${qs.length ? `<div class="c"><h2>Hardest questions to prepare</h2>${qs.map((q) => `<div class="q"><b>${esc(q.persona)}: “${esc(q.question)}”</b><span class="m">${esc(q.strategy)}</span></div>`).join('')}</div>` : ''}
<p class="m">Shared by the speaker from GoPresent. Contains no audio, video or full transcript.</p>
</div></body></html>`;
}

export function downloadFile(name: string, content: string, type = 'text/html') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
