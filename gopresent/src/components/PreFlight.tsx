import { ChevronDown, FileUp, Lock, Plane, RotateCcw, Sparkles, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import type { PlanStatus } from '../App';
import { AUDIENCE_ORDER, AUDIENCES } from '../engine/audiences';
import { clearHistory } from '../engine/history';
import type { Phase } from '../engine/machine';
import { parseTextDeck } from '../engine/parseText';
import { SAMPLE_OUTLINE } from '../engine/sample';
import { formatClock } from '../engine/text';
import type { Audience, FlightOverrides, HistoryEntry, ScriptMode, SourceDeck } from '../engine/types';
import { ingestFile } from '../services/ingest';
import { GrowthCurve } from './GrowthCurve';
import { Btn, Card, Chip } from './ui';

interface Props {
  phase: Extract<Phase, { name: 'IDLE' | 'PARSING' | 'READY' }>;
  audience: Audience;
  overrides: FlightOverrides;
  ai: boolean;
  planStatus: PlanStatus;
  history: HistoryEntry[];
  onLoad: (load: () => Promise<SourceDeck>) => void;
  onConfigure: (a: Audience, o: FlightOverrides) => void;
  onStart: () => void;
  onReset: () => void;
  onHistoryCleared: () => void;
}

const SCRIPT_MODES: { id: ScriptMode; label: string; hint: string }[] = [
  { id: 'SYNTHESIZED', label: 'Coach-written script', hint: 'A spoken script sized to each slide’s time budget.' },
  { id: 'EMBEDDED_NOTES', label: 'My speaker notes', hint: 'Uses the notes in your deck; falls back to a script where empty.' },
  { id: 'CUE_CARDS', label: 'Cue cards (ad-lib)', hint: 'Key points only. You improvise around them.' },
];

export function PreFlight(p: Props) {
  const [dragging, setDragging] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const ready = p.phase.name === 'READY' ? p.phase : null;
  const parsing = p.phase.name === 'PARSING';
  const error = p.phase.name === 'IDLE' ? p.phase.error : undefined;

  const pick = (f: File | undefined) => f && p.onLoad(() => ingestFile(f));
  const set = (patch: Partial<FlightOverrides>) => p.onConfigure(p.audience, { ...p.overrides, ...patch });

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Go<span className="text-pink">Present</span>
          </h1>
          <p className="text-sm font-semibold text-black/60">Presentation flight simulator · Win every room</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip tone={p.ai ? 'blue' : 'white'}>
            <Sparkles size={12} /> {p.ai ? 'AI coach connected' : 'On-device coach'}
          </Chip>
          <PrivacyChip ai={p.ai} />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <Card title={<>1 · Your deck</>} accent="var(--color-pink)">
            {ready ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-lg font-black">{ready.plan.deckTitle}</div>
                  <div className="text-sm text-black/60">
                    {ready.plan.slides.length} slides · {ready.deck.kind.toUpperCase()}
                  </div>
                </div>
                <Btn onClick={p.onReset}>
                  <RotateCcw size={16} /> Change
                </Btn>
              </div>
            ) : (
              <>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileRef.current?.click()}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    pick(e.dataTransfer.files[0]);
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-2 border-3 border-dashed border-black px-4 py-10 text-center transition-colors ${dragging ? 'bg-yellow/40' : 'bg-cream hover:bg-yellow/20'}`}
                >
                  <FileUp size={32} />
                  <div className="text-lg font-black">{parsing ? 'Reading your deck…' : 'Drop slides here'}</div>
                  <div className="text-sm text-black/60">PDF · PPTX · Markdown · TXT, parsed in your browser</div>
                  <input ref={fileRef} type="file" className="hidden" accept=".pdf,.pptx,.md,.txt,.html,.htm" onChange={(e) => pick(e.target.files?.[0])} />
                </div>
                <p className="mt-2 text-xs text-black/50">Google Slides or Keynote? Use File → Download → PDF, then drop the PDF here.</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Btn onClick={() => setPasting((v) => !v)} disabled={parsing}>
                    Paste an outline
                  </Btn>
                  <Btn tone="yellow" disabled={parsing} onClick={() => p.onLoad(async () => ({ ...parseTextDeck(SAMPLE_OUTLINE), kind: 'sample' }))}>
                    Try a sample deck
                  </Btn>
                </div>
                {pasting && (
                  <div className="mt-4">
                    <textarea
                      value={pasted}
                      onChange={(e) => setPasted(e.target.value)}
                      rows={8}
                      placeholder={'# Slide title\n- key point with a number\n- another point\nNotes: what you plan to say\n\n# Next slide…'}
                      className="w-full border-3 border-black bg-white p-3 font-mono text-sm"
                    />
                    <Btn tone="ink" className="mt-2" disabled={!pasted.trim()} onClick={() => p.onLoad(async () => parseTextDeck(pasted))}>
                      Use this outline
                    </Btn>
                  </div>
                )}
                {error && (
                  <div className="mt-4 flex items-start gap-2 border-3 border-black bg-red/10 p-3 text-sm font-semibold">
                    <TriangleAlert size={18} className="shrink-0 text-red" /> {error}
                  </div>
                )}
              </>
            )}
          </Card>

          <Card title="2 · Who is in the room?" accent="var(--color-pink)">
            <div className="grid grid-cols-2 gap-3">
              {AUDIENCE_ORDER.map((id) => {
                const a = AUDIENCES[id];
                const on = p.audience === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => p.onConfigure(id, p.overrides)}
                    className={`brutal-btn p-3 text-left ${on ? 'bg-ink text-white' : 'bg-white'}`}
                  >
                    <div className="font-black">{a.label}</div>
                    <div className={`mt-1 text-xs ${on ? 'text-white/70' : 'text-black/55'}`}>{a.wants}</div>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="brutal bg-white p-5">
            <Btn tone="pink" className="w-full py-4 text-xl" disabled={!ready} onClick={p.onStart}>
              <Plane size={22} /> Start flight
            </Btn>
            <div className="mt-3 text-center font-mono text-xs text-black/60">
              {ready ? (
                <>
                  {formatClock(ready.plan.targetDurationSec * 1000)} · {ready.plan.slides.length} slides · depth {ready.plan.depth}/5 · {ready.plan.pillar}
                  {ready.plan.qaBufferSec > 0 && <> · Q&A {formatClock(ready.plan.qaBufferSec * 1000)}</>}
                  <span className="ml-2">{planStatusLabel(p.planStatus)}</span>
                </>
              ) : (
                'Add a deck to start. Everything else is inferred.'
              )}
            </div>

            <details className="mt-4 border-t-3 border-black pt-3">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-black uppercase tracking-wider">
                <ChevronDown size={16} /> Customize flight
              </summary>
              <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <label className="block">
                  <span className="font-bold">Duration (minutes)</span>
                  <input
                    type="number"
                    min={3}
                    max={60}
                    placeholder={ready ? String(Math.round(ready.plan.targetDurationSec / 60)) : 'auto'}
                    value={p.overrides.targetDurationSec ? p.overrides.targetDurationSec / 60 : ''}
                    onChange={(e) => set({ targetDurationSec: e.target.value ? Math.min(60, Math.max(3, Number(e.target.value))) * 60 : null })}
                    className="mt-1 w-full border-3 border-black p-2 font-mono"
                  />
                </label>
                <label className="block">
                  <span className="font-bold">Audience familiarity (1 novice, 5 expert)</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={p.overrides.depth ?? ready?.plan.depth ?? 3}
                    onChange={(e) => set({ depth: Number(e.target.value) })}
                    className="mt-3 w-full accent-pink"
                  />
                </label>
                <fieldset className="sm:col-span-2">
                  <legend className="font-bold">Script</legend>
                  <div className="mt-1 grid gap-2 sm:grid-cols-3">
                    {SCRIPT_MODES.map((m) => (
                      <label key={m.id} className={`cursor-pointer border-3 border-black p-2 ${p.overrides.scriptMode === m.id ? 'bg-yellow' : 'bg-white'}`}>
                        <input type="radio" className="sr-only" name="script" checked={p.overrides.scriptMode === m.id} onChange={() => set({ scriptMode: m.id })} />
                        <div className="font-bold">{m.label}</div>
                        <div className="text-xs text-black/60">{m.hint}</div>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="flex items-center gap-2 sm:col-span-2">
                  <input type="checkbox" checked={p.overrides.qaBuffer} onChange={(e) => set({ qaBuffer: e.target.checked })} className="size-5 accent-pink" />
                  <span className="font-bold">Reserve time for Q&A</span>
                  <span className="text-black/60">({Math.round(AUDIENCES[p.audience].qaShare * 100)}% for {AUDIENCES[p.audience].short})</span>
                </label>
                <label className="block sm:col-span-2">
                  <span className="font-bold">What must this meeting achieve?</span>
                  <span className="text-black/60"> One per line. Leave empty to infer from the deck.</span>
                  <textarea
                    rows={3}
                    value={p.overrides.objectives}
                    onChange={(e) => set({ objectives: e.target.value })}
                    placeholder={ready?.plan.objectives.join('\n')}
                    className="mt-1 w-full border-3 border-black p-2"
                  />
                </label>
              </div>
            </details>
          </div>
        </div>

        <div className="space-y-6">
          {ready ? (
            <>
              <Card title="Pre-flight brief" accent="var(--color-blue)">
                <p className="mb-4 border-l-4 border-pink pl-3 text-sm font-semibold">{AUDIENCES[p.audience].roast}</p>
                {ready.plan.flightChecks.length > 0 ? (
                  <ul className="space-y-2 text-sm">
                    {ready.plan.flightChecks.map((c) => (
                      <li key={c} className="flex gap-2">
                        <TriangleAlert size={16} className="mt-0.5 shrink-0 text-yellow" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm font-semibold text-green">No structural gaps found. Go fly.</p>
                )}
                <p className="mt-3 text-xs text-black/50">These are suggestions. You can start flying now and fix them later.</p>
              </Card>
              <Card title="Flight plan" accent="var(--color-blue)">
                <ol className="space-y-2">
                  {ready.plan.slides.map((s) => (
                    <li key={s.index} className="flex items-start justify-between gap-3 border-b-2 border-black/10 pb-2 text-sm last:border-0">
                      <div className="min-w-0">
                        <div className="font-bold">
                          <span className="mr-2 font-mono text-black/40">{String(s.index + 1).padStart(2, '0')}</span>
                          {s.headline}
                        </div>
                        <div className="mt-0.5 text-xs text-black/55">{s.hook}</div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold">{formatClock(s.allocatedSec * 1000)}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            </>
          ) : (
            <Card title="How it works" accent="var(--color-blue)">
              <ol className="space-y-3 text-sm">
                <li>
                  <b>1. Drop a deck, pick the room.</b> Timing, depth and focus are inferred. Start in under 15 seconds.
                </li>
                <li>
                  <b>2. Fly it out loud.</b> The teleprompter follows your voice and stops when you stop. Pace and time show up as a soft glow at the screen edges, with no pop-ups while you speak.
                </li>
                <li>
                  <b>3. Get the debrief.</b> Score, phrasing upgrades, and the 10 questions this room will ask you.
                </li>
              </ol>
            </Card>
          )}
          {p.history.length > 0 && (
            <Card title="Your growth curve" accent="var(--color-green)">
              <GrowthCurve history={p.history} />
              <div className="mt-3 flex items-center justify-between text-xs text-black/50">
                <span>Stored only in this browser.</span>
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    clearHistory();
                    p.onHistoryCleared();
                  }}
                >
                  Clear history
                </button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function planStatusLabel(s: PlanStatus) {
  switch (s) {
    case 'enriching':
      return '· AI coach is refining the script…';
    case 'ai':
      return '· AI script ready';
    case 'failed':
      return '· using on-device script';
    default:
      return '';
  }
}

function PrivacyChip({ ai }: { ai: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 border-2 border-black bg-green px-2 py-0.5 text-xs font-bold text-white">
        <Lock size={12} /> Private by design
      </button>
      {open && (
        <div className="brutal absolute right-0 z-10 mt-2 w-80 p-3 text-xs leading-relaxed">
          <p>
            <b>Your deck</b> is parsed in this browser. The file is never uploaded.
          </p>
          <p className="mt-2">
            <b>Video</b> is analysed frame by frame in memory to estimate head pose. It is never recorded or sent anywhere.
          </p>
          <p className="mt-2">
            <b>Audio</b> is transcribed by your browser’s speech service. Before you start, the setup screen tells you whether that runs on your device or in the cloud. GoPresent does not store audio.
          </p>
          <p className="mt-2">
            <b>{ai ? 'AI coach:' : 'AI coach (off):'}</b> slide text and your transcript are sent to generate scripts and the debrief. They are not stored, and not used for model training.
          </p>
          <p className="mt-2">
            <b>Scores</b> stay in this browser. Sharing is always your choice.
          </p>
        </div>
      )}
    </span>
  );
}
