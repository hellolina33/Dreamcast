import { dimensionLabel } from '../engine/debrief';
import type { DimensionScores } from '../engine/types';

const SHORT: Record<keyof DimensionScores, string> = { time: 'Time', align: 'Align', persuade: 'Persuade', rhythm: 'Rhythm', gaze: 'Gaze' };
const KEYS: (keyof DimensionScores)[] = ['time', 'align', 'persuade', 'rhythm', 'gaze'];

export function Radar({ dims, size = 280 }: { dims: DimensionScores; size?: number }) {
  const keys = KEYS.filter((k) => dims[k] !== null);
  const c = size / 2;
  const R = size / 2 - 56;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length;
    return [c + Math.cos(a) * R * (v / 100), c + Math.sin(a) * R * (v / 100)] as const;
  };
  const poly = keys.map((k, i) => pt(i, dims[k] as number).join(',')).join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[280px]" role="img" aria-label={keys.map((k) => `${dimensionLabel(k)} ${dims[k]}`).join(', ')}>
      {[25, 50, 75, 100].map((ring) => (
        <polygon key={ring} points={keys.map((_, i) => pt(i, ring).join(',')).join(' ')} fill="none" stroke="#000" strokeOpacity={ring === 100 ? 0.6 : 0.12} strokeWidth={ring === 100 ? 2 : 1} />
      ))}
      {keys.map((_, i) => {
        const [x, y] = pt(i, 100);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#000" strokeOpacity={0.12} />;
      })}
      <polygon points={poly} fill="var(--color-pink)" fillOpacity={0.25} stroke="var(--color-pink)" strokeWidth={3} strokeLinejoin="round" />
      {keys.map((k, i) => {
        const [x, y] = pt(i, 122);
        const anchor = Math.abs(x - c) < 4 ? 'middle' : x > c ? 'start' : 'end';
        return (
          <text key={k} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className="fill-black text-[11px] font-bold">
            {SHORT[k]} {dims[k]}
          </text>
        );
      })}
    </svg>
  );
}
