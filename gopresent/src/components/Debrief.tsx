import { Check, ChevronRight, Download, FileDown, Minus, Plane, RotateCcw, Sparkles, X } from 'lucide-react';
import { AUDIENCES } from '../engine/audiences';
import { dimensionLabel } from '../engine/debrief';
import { downloadFile, snapshotHtml } from '../engine/snapshot';
import { formatClock } from '../engine/text';
import type { Debrief as DebriefT, DimensionScores, EngineSource, FlightPlan, FlightRecording, HistoryEntry, ObjectiveStatus, RemediationCategory } from '../engine/types';
import { GrowthCurve } from './GrowthCurve';
import { Radar } from './Radar';
import { Btn, Card, Chip, scoreTone } from './ui';

interface Props {
  plan: FlightPlan;
  recording: FlightRecording;
  debrief: DebriefT;
  hydrating: boolean;
  history: HistoryEntry[];
  onRefly: () => void;
  onNewDeck: () => void;
}

const CATEGORY_LABEL: Record<RemediationCategory, string> = {
  HEDGE_AND_UNCERTAINTY: 'Hedge',
  DIMINISHER: 'Diminisher',
  DEFENSIVE_APOLOGY: 'Apology',
  FILLER: 'Filler',
  BURIED_LEAD: 'Buried lead',
};

const STATUS: Record<ObjectiveStatus, { label: string; tone: 'green' | 'yellow' | 'ink'; icon: typeof Check }> = {
  MET: { label: 'MET', tone: 'green', icon: Check },
  PARTIAL: { label: 'PARTIAL', tone: 'yellow', icon: Minus },
  NOT_MET: { label: 'NOT MET', tone: 'ink', icon: X },
};

function SourceBadge({ source, hydrating }: { source: EngineSource; hydrating: boolean }) {
  if (source === 'ai') return <Chip tone="blue"><Sparkles size={10} /> AI coach</Chip>;
  if (hydrating) return <Chip tone="yellow" className="animate-pulse">AI coach refining…</Chip>;
  return <Chip>On-device</Chip>;
}

export function Debrief({ plan, recording, debrief: d, hydrating, history, onRefly, onNewDeck }: Props) {
  const keys = (Object.keys(d.dims) as (keyof DimensionScores)[]).filter((k) => d.dims[k] !== null);
  const focus = keys.reduce((lo, k) => ((d.dims[k] as number) < (d.dims[lo] as number) ? k : lo), keys[0]);
  const maxMs = Math.max(...d.slideVariance.map((v) => Math.max(v.allocatedMs, v.actualMs)), 1);

  const copySummary = () => {
    const text = [
      `GoPresent · ${plan.deckTitle} (${AUDIENCES[plan.audience].label})`,
      `GEI ${d.gei}/100 · ${keys.map((k) => `${dimensionLabel(k)} ${d.dims[k]}`).join(' · ')}`,
      d.summary,
      ...d.risks.map((r) => `• ${r}`),
    ].join('\n');
    void navigator.clipboard?.writeText(text);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-black uppercase tracking-[0.2em] text-pink">GoPresent · Executive debrief</div>
          <h1 className="text-3xl font-black">{plan.deckTitle}</h1>
          <div className="font-mono text-xs text-black/50">
            {d.flightId.toUpperCase()} · {AUDIENCES[plan.audience].label} · {recording.mode.replace('_', ' ').toLowerCase()}
          </div>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Btn onClick={copySummary}>Copy summary</Btn>
          <Btn onClick={() => downloadFile(`gopresent-snapshot-${d.flightId}.html`, snapshotHtml(plan, d))} title="A one-page file for your mentor. Nothing is uploaded.">
            <Download size={16} /> Mentor snapshot
          </Btn>
          <Btn tone="ink" onClick={() => window.print()}>
            <FileDown size={16} /> Export PDF
          </Btn>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card title="Global Executive Index" accent="var(--color-blue)">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <div className="text-7xl font-black leading-none" style={{ color: scoreTone(d.gei) }}>
                {d.gei}
              </div>
              <div className="mt-1 text-sm font-bold text-black/50">out of 100</div>
            </div>
            <Radar dims={d.dims} />
          </div>
          <ul className="mt-4 space-y-2">
            {keys.map((k) => (
              <li key={k} className="flex items-center gap-3 text-sm">
                <span className="w-40 font-bold">{dimensionLabel(k)}</span>
                <span className="h-3 flex-1 border-2 border-black bg-cream">
                  <span className="block h-full" style={{ width: `${d.dims[k]}%`, background: scoreTone(d.dims[k] as number) }} />
                </span>
                <span className="w-8 text-right font-mono font-bold">{d.dims[k]}</span>
                {k === focus && <Chip tone="pink">FOCUS</Chip>}
              </li>
            ))}
          </ul>
          {d.dims.gaze === null && <p className="mt-3 text-xs text-black/50">Eye contact not measured in Audio-only mode; the other four dimensions are re-weighted.</p>}
          <div className="mt-4 grid grid-cols-3 gap-2 border-t-2 border-black/10 pt-3 text-center font-mono text-xs">
            <div>
              <div className="text-lg font-bold">{d.metrics.avgWpm}</div>WPM
            </div>
            <div>
              <div className="text-lg font-bold">{d.metrics.fillerCount}</div>fillers
            </div>
            <div>
              <div className="text-lg font-bold">
                {formatClock(d.metrics.totalMs)}
              </div>
              of {formatClock(d.metrics.targetMs)}
            </div>
          </div>
        </Card>

        <Card title={<>Executive summary <SourceBadge source={d.auditSource} hydrating={hydrating} /></>} accent="var(--color-blue)">
          <p className="text-lg font-semibold leading-snug">{d.summary}</p>
          <div className="mt-5">
            <div className="mb-2 text-xs font-black uppercase tracking-wider">Objectives</div>
            <ul className="space-y-2">
              {d.objectives.map((o) => {
                const st = STATUS[o.status];
                return (
                  <li key={o.objective} className="flex items-start gap-3 text-sm">
                    <Chip tone={st.tone} className="w-24 shrink-0 justify-center">
                      <st.icon size={12} /> {st.label}
                    </Chip>
                    <span>
                      {o.objective}
                      {o.evidence && <span className="block text-xs text-black/50">“{o.evidence}”</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-black uppercase tracking-wider text-green">What worked</div>
              <ul className="space-y-1 text-sm">{d.strengths.length ? d.strengths.map((s) => <li key={s}>+ {s}</li>) : <li className="text-black/50">Nothing stood out yet. Fly again.</li>}</ul>
            </div>
            <div>
              <div className="mb-2 text-xs font-black uppercase tracking-wider text-red">What will cost you</div>
              <ul className="space-y-1 text-sm">{d.risks.length ? d.risks.map((s) => <li key={s}>– {s}</li>) : <li className="text-black/50">No critical risks.</li>}</ul>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Time budget by slide" accent="var(--color-blue)" className="mt-6">
        <div className="space-y-2">
          {d.slideVariance.map((v) => {
            const over = v.actualMs > v.allocatedMs * 1.1;
            return (
              <div key={v.index} className="grid grid-cols-[2rem_1fr_7rem] items-center gap-3 text-sm sm:grid-cols-[2rem_14rem_1fr_7rem]">
                <span className="font-mono text-black/40">{String(v.index + 1).padStart(2, '0')}</span>
                <span className="hidden truncate font-semibold sm:block">{v.headline}</span>
                <span className="relative h-4 border-2 border-black bg-cream">
                  <span className="absolute inset-y-0 left-0" style={{ width: `${(v.actualMs / maxMs) * 100}%`, background: over ? 'var(--color-red)' : 'var(--color-green)' }} />
                  <span className="absolute inset-y-[-4px] w-0.5 bg-black" style={{ left: `${(v.allocatedMs / maxMs) * 100}%` }} title="Budget" />
                </span>
                <span className={`text-right font-mono text-xs ${over ? 'font-bold text-red' : ''}`}>
                  {formatClock(v.actualMs)} / {formatClock(v.allocatedMs)}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title={<>Phrasing upgrades <SourceBadge source={d.auditSource} hydrating={hydrating} /></>} accent="var(--color-pink)" className="mt-6">
        {d.remediations.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-3 border-black text-xs uppercase tracking-wider">
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">What you said</th>
                  <th className="py-2">Executive version</th>
                </tr>
              </thead>
              <tbody>
                {d.remediations.map((r) => (
                  <tr key={r.id} className="border-b-2 border-black/10 align-top">
                    <td className="py-3 pr-3 font-mono text-xs whitespace-nowrap">
                      {formatClock(r.tMs)}
                      <div className="mt-1">
                        <Chip>{CATEGORY_LABEL[r.category]}</Chip>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-black/70">“{r.spoken}”</td>
                    <td className="py-3">
                      <div className="font-semibold">{r.executive}</div>
                      <div className="mt-1 text-xs text-black/50">{r.rationale}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-black/50">Placeholders like [X%] mark where your claim needs evidence. The coach never makes up numbers for you.</p>
          </div>
        ) : (
          <p className="text-sm font-semibold">{d.metrics.words ? 'No hedges, apologies or fillers detected. Clean delivery.' : 'No speech captured.'}</p>
        )}
      </Card>

      <Card title={<>10 questions this room will ask <SourceBadge source={d.defenseSource} hydrating={hydrating} /></>} accent="var(--color-pink)" className="mt-6">
        <div className="space-y-2">
          {d.defense.map((q) => (
            <details key={q.id} className="group border-3 border-black bg-white">
              <summary className="flex cursor-pointer list-none items-start gap-3 p-3">
                <ChevronRight size={18} className="mt-0.5 shrink-0 transition-transform group-open:rotate-90" />
                <span className="flex-1">
                  <span className="mr-2 font-mono text-xs text-black/50">{q.id.toUpperCase()}</span>
                  <b>{q.persona}</b> · {q.topic}
                  <span className="mt-1 block font-semibold">“{q.question}”</span>
                </span>
                <Chip tone={q.risk === 'HIGH' ? 'pink' : q.risk === 'MEDIUM' ? 'yellow' : 'white'}>{q.risk}</Chip>
              </summary>
              <dl className="grid gap-3 border-t-2 border-black/10 p-4 text-sm sm:grid-cols-[10rem_1fr]">
                <dt className="font-bold">Target</dt>
                <dd>{q.target}</dd>
                <dt className="font-bold">Why they ask</dt>
                <dd>{q.intent}</dd>
                <dt className="font-bold">Answer structure</dt>
                <dd>{q.strategy}</dd>
                <dt className="font-bold">Model answer</dt>
                <dd className="border-l-4 border-green bg-green/5 p-2">{q.modelAnswer}</dd>
              </dl>
            </details>
          ))}
        </div>
      </Card>

      {recording.interruptions.length > 0 && (
        <Card title="How you handled interruptions" accent="var(--color-pink)" className="mt-6">
          <ul className="space-y-3 text-sm">
            {recording.interruptions.map((it, i) => (
              <li key={i}>
                <div className="font-bold">
                  Slide {it.slideIndex + 1}: “{it.question}”
                </div>
                <div className="mt-1 text-black/70">{it.answer ? `You said: “${it.answer}”` : 'No spoken answer captured.'}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {history.length > 1 && (
        <Card title="Your growth curve" accent="var(--color-green)" className="mt-6">
          <GrowthCurve history={history} />
        </Card>
      )}

      <div className="no-print mt-8 flex flex-wrap justify-between gap-3">
        <Btn onClick={onNewDeck}>
          <RotateCcw size={16} /> New deck
        </Btn>
        <Btn tone="pink" className="px-6 py-3 text-lg" onClick={onRefly}>
          <Plane size={18} /> Fly it again
        </Btn>
      </div>
    </div>
  );
}
