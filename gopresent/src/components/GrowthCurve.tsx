import type { HistoryEntry } from '../engine/types';

/** Longitudinal Global Executive Index across flights, with filler rate as a secondary cue. */
export function GrowthCurve({ history }: { history: HistoryEntry[] }) {
  const pts = history.slice(-20);
  const W = 320;
  const H = 110;
  const pad = 18;
  const x = (i: number) => pad + (pts.length === 1 ? (W - 2 * pad) / 2 : (i * (W - 2 * pad)) / (pts.length - 1));
  const y = (v: number) => H - pad - (v / 100) * (H - 2 * pad);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.gei).toFixed(1)}`).join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const delta = last.gei - first.gei;

  return (
    <div>
      <div className="mb-2 flex items-baseline gap-3">
        <span className="text-4xl font-black">{last.gei}</span>
        <span className="text-sm font-bold text-black/60">latest GEI</span>
        {pts.length > 1 && (
          <span className={`ml-auto font-mono text-sm font-bold ${delta >= 0 ? 'text-green' : 'text-red'}`}>
            {delta >= 0 ? '+' : ''}
            {delta} over {pts.length} flights
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`GEI trend: ${pts.map((p) => p.gei).join(', ')}`}>
        {[25, 50, 75].map((g) => (
          <line key={g} x1={pad} x2={W - pad} y1={y(g)} y2={y(g)} stroke="#000" strokeOpacity={0.1} strokeDasharray="3 3" />
        ))}
        <path d={path} fill="none" stroke="var(--color-pink)" strokeWidth={3} strokeLinejoin="round" />
        {pts.map((p, i) => (
          <circle key={p.flightId} cx={x(i)} cy={y(p.gei)} r={4} fill="#fff" stroke="#000" strokeWidth={2}>
            <title>{`${new Date(p.at).toLocaleDateString()} · ${p.deckTitle} · GEI ${p.gei} · ${p.avgWpm} WPM`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-1 grid grid-cols-2 gap-2 font-mono text-xs">
        <div>
          Pace <b>{last.avgWpm} WPM</b>
        </div>
        <div>
          Fillers <b>{last.fillerPer100}/100 words</b>
          {pts.length > 1 && <span className={last.fillerPer100 <= first.fillerPer100 ? 'text-green' : 'text-red'}> ({(last.fillerPer100 - first.fillerPer100).toFixed(1)})</span>}
        </div>
      </div>
    </div>
  );
}
