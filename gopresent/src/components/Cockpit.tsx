import { Mic, MicOff, Pause, Play, Square, Video, VideoOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScriptAligner } from '../engine/align';
import { interruptionFor } from '../engine/defense';
import { classifyPace, classifyTime, countWords, Debounced, PaceMeter, type PaceState, type TimeState } from '../engine/pace';
import { coverage } from '../engine/scoring';
import { formatClock } from '../engine/text';
import type { FlightPlan, FlightRecording, GazeSample, Interruption, PracticeMode, SpokenSegment } from '../engine/types';
import { GazeTracker } from '../services/gaze';
import { openMedia, speak, type MediaHandles } from '../services/media';
import { detectSpeech, SpeechEngine } from '../services/speech';

interface Props {
  plan: FlightPlan;
  mode: PracticeMode;
  onEnd: (rec: FlightRecording, mode: PracticeMode) => void;
  onAbort: () => void;
}

const PACE_GLOW: Record<PaceState, { color: string; opacity: number; pulse: boolean }> = {
  IDLE: { color: 'transparent', opacity: 0, pulse: false },
  SLOW: { color: '#00A9DC', opacity: 0.12, pulse: false },
  OPTIMAL: { color: '#00A9DC', opacity: 0.25, pulse: false },
  RUSHING: { color: '#FDB12B', opacity: 0.45, pulse: true },
  CRITICAL: { color: '#FF2938', opacity: 0.5, pulse: false },
};
const TIME_GLOW: Record<TimeState, { color: string; opacity: number }> = {
  OK: { color: 'transparent', opacity: 0 },
  WARNING: { color: '#FDB12B', opacity: 0.4 },
  OVERRUN: { color: '#FF2938', opacity: 0.5 },
};

/** Word index ranges of each sentence, for the two-line prompter window. */
function sentenceRanges(script: string): { start: number; end: number; words: string[] }[] {
  const raw = script.split(/\s+/).filter(Boolean);
  const out: { start: number; end: number; words: string[] }[] = [];
  let start = 0;
  raw.forEach((w, i) => {
    if (/[.!?]["”)]?$/.test(w) || i === raw.length - 1) {
      out.push({ start, end: i + 1, words: raw.slice(start, i + 1) });
      start = i + 1;
    }
  });
  return out;
}

export function Cockpit({ plan, mode, onEnd, onAbort }: Props) {
  const slides = plan.slides;
  const cueCards = plan.scriptMode === 'CUE_CARDS';
  const vision = mode !== 'AUDIO_ONLY';

  const [slideIdx, setSlideIdx] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [onScript, setOnScript] = useState(true);
  const [paused, setPaused] = useState(false);
  const [interrupt, setInterrupt] = useState<{ persona: string; question: string } | null>(null);
  const [speechOk, setSpeechOk] = useState<boolean | null>(null);
  const [selfView, setSelfView] = useState(false);
  const [, setFrame] = useState(0);

  // Mutable flight state lives in refs so the 250ms clock and speech callbacks never go stale.
  const r = useRef({
    slideIdx: 0,
    paused: false,
    interrupted: false,
    lastTick: performance.now(),
    totalMs: 0,
    slideMs: slides.map(() => 0),
    segments: [] as SpokenSegment[],
    gaze: [] as GazeSample[],
    wpmSeries: [] as { tMs: number; wpm: number }[],
    interruptions: [] as Interruption[],
    lastSpeechAt: performance.now(),
    lastWpmSample: 0,
    interruptedSlides: new Set<number>(),
    spokenOnSlide: slides.map(() => ''),
    wpm: 0,
    pace: new Debounced<PaceState>('IDLE', 2500),
    gazeLost: new Debounced<boolean>(false, 2000),
    meter: new PaceMeter(15000),
    startedAt: Date.now(),
    ended: false,
  });
  const aligners = useMemo(() => slides.map((s) => new ScriptAligner(s.script)), [slides]);
  const ranges = useMemo(() => slides.map((s) => sentenceRanges(s.script)), [slides]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [interim, setInterim] = useState('');
  const hostileSlides = useMemo(() => {
    // Interrupt on up to three content slides, skipping the opener so the speaker can settle in.
    const eligible = slides.map((s) => s.index).filter((i) => i > 0);
    return new Set(eligible.filter((_, k) => k % 2 === 0).slice(0, 3));
  }, [slides]);

  const goTo = useCallback(
    (i: number) => {
      const next = Math.max(0, Math.min(slides.length - 1, i));
      r.current.slideIdx = next;
      setSlideIdx(next);
      setCursor(aligners[next].cursor);
      setInterim('');
    },
    [slides.length, aligners],
  );

  const finish = useCallback(() => {
    const s = r.current;
    if (s.ended) return;
    s.ended = true;
    onEnd(
      {
        flightId: plan.flightId,
        startedAt: s.startedAt,
        mode,
        durationMs: s.totalMs,
        segments: s.segments,
        slideMs: s.slideMs,
        gaze: vision ? s.gaze : null,
        wpmSeries: s.wpmSeries,
        interruptions: s.interruptions,
      },
      mode,
    );
  }, [onEnd, plan.flightId, mode, vision]);

  const resumeFromInterrupt = useCallback(() => {
    window.speechSynthesis?.cancel();
    r.current.interrupted = false;
    setInterrupt(null);
  }, []);

  const togglePause = useCallback(() => {
    r.current.paused = !r.current.paused;
    setPaused(r.current.paused);
  }, []);

  // Speech.
  useEffect(() => {
    let engine: SpeechEngine | null = null;
    let cancelled = false;
    void detectSpeech().then((privacy) => {
      if (cancelled) return;
      if (privacy === 'unsupported') {
        setSpeechOk(false);
        return;
      }
      engine = new SpeechEngine(
        {
          onInterim: (text) => {
            const s = r.current;
            if (s.paused) return;
            s.lastSpeechAt = performance.now();
            setInterim(text);
            if (s.interrupted || !text) return;
            const a = aligners[s.slideIdx];
            const st = a.update(`${s.spokenOnSlide[s.slideIdx]} ${text}`);
            setCursor(st.cursor);
            setOnScript(st.onScript);
          },
          onFinal: (text) => {
            const s = r.current;
            if (!text || s.paused) return;
            s.lastSpeechAt = performance.now();
            if (s.interrupted) {
              const last = s.interruptions[s.interruptions.length - 1];
              if (last) last.answer = `${last.answer} ${text}`.trim();
              return;
            }
            s.segments.push({ text, tMs: s.totalMs, slideIndex: s.slideIdx });
            s.spokenOnSlide[s.slideIdx] = `${s.spokenOnSlide[s.slideIdx]} ${text}`.trim();
            s.meter.push(performance.now(), countWords(text));
            const a = aligners[s.slideIdx];
            const st = a.update(s.spokenOnSlide[s.slideIdx]);
            setCursor(st.cursor);
            setOnScript(st.onScript);
            setInterim('');
          },
          onError: (err) => {
            if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'unsupported') setSpeechOk(false);
          },
        },
        'en-US',
        privacy,
      );
      engine.start();
      setSpeechOk(true);
    });
    return () => {
      cancelled = true;
      engine?.stop();
    };
  }, [aligners]);

  // Camera + gaze (Full Simulator / Hostile only).
  useEffect(() => {
    if (!vision) return;
    let media: MediaHandles | null = null;
    let tracker: GazeTracker | null = null;
    let cancelled = false;
    (async () => {
      try {
        media = await openMedia(true);
        if (cancelled || !videoRef.current) return media.stop();
        videoRef.current.srcObject = media.stream;
        await videoRef.current.play();
        tracker = new GazeTracker(videoRef.current);
        await tracker.init();
        if (cancelled) return tracker.stop();
        tracker.start((sample) => {
          const s = r.current;
          if (s.paused || s.interrupted) return;
          const aligned = sample?.aligned ?? false;
          s.gaze.push({ tMs: s.totalMs, yaw: sample?.yaw ?? 90, pitch: sample?.pitch ?? 0, aligned });
          s.gazeLost.next(!aligned, performance.now());
        });
      } catch (e) {
        console.warn('Gaze tracking unavailable', e);
      }
    })();
    return () => {
      cancelled = true;
      tracker?.stop();
      media?.stop();
    };
  }, [vision]);

  // Flight clock: 4 Hz is plenty for glows and timers.
  useEffect(() => {
    const id = setInterval(() => {
      const s = r.current;
      const now = performance.now();
      const dt = now - s.lastTick;
      s.lastTick = now;
      if (!s.paused && !s.interrupted) {
        s.totalMs += dt;
        s.slideMs[s.slideIdx] += dt;
        // Classic auto-scroll at 140 WPM when the browser cannot hear the speaker.
        if (speechOk === false && !cueCards) {
          const a = aligners[s.slideIdx];
          a.cursor = Math.min(a.words.length, a.cursor + (dt / 60000) * 140);
          setCursor(Math.floor(a.cursor));
        }
      }
      s.wpm = s.meter.wpm(now);
      s.pace.next(classifyPace(s.wpm), now);
      if (s.totalMs - s.lastWpmSample >= 5000 && s.wpm > 0) {
        s.wpmSeries.push({ tMs: s.totalMs, wpm: s.wpm });
        s.lastWpmSample = s.totalMs;
      }
      // Hostile Defense: interrupt once the speaker is 40% into a chosen slide.
      if (mode === 'HOSTILE' && !s.interrupted && !s.paused && hostileSlides.has(s.slideIdx) && !s.interruptedSlides.has(s.slideIdx)) {
        const budget = slides[s.slideIdx].allocatedSec * 1000;
        if (s.slideMs[s.slideIdx] > budget * 0.4) {
          s.interruptedSlides.add(s.slideIdx);
          s.interrupted = true;
          const q = interruptionFor(plan, s.slideIdx);
          s.interruptions.push({ slideIndex: s.slideIdx, question: q.question, answer: '' });
          setInterrupt(q);
          speak(`${q.persona} here. ${q.question}`);
        }
      }
      setFrame((f) => f + 1);
    }, 250);
    return () => clearInterval(id);
  }, [aligners, cueCards, hostileSlides, mode, plan, slides, speechOk]);

  // Auto-advance once the last line of a slide has been spoken.
  useEffect(() => {
    if (cueCards || speechOk === false) return;
    const a = aligners[slideIdx];
    if (a.words.length && cursor >= a.words.length && slideIdx < slides.length - 1) {
      const t = setTimeout(() => goTo(slideIdx + 1), 900);
      return () => clearTimeout(t);
    }
  }, [cursor, slideIdx, aligners, cueCards, speechOk, slides.length, goTo]);

  // Keyboard and presentation clickers (which send PageDown/PageUp or arrows).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (r.current.interrupted) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          resumeFromInterrupt();
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goTo(r.current.slideIdx + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goTo(r.current.slideIdx - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePause();
      } else if (e.key === 'ArrowDown' && !cueCards) {
        // Manual nudge: jump the prompter to the next sentence.
        e.preventDefault();
        const a = aligners[r.current.slideIdx];
        const next = ranges[r.current.slideIdx].find((rg) => rg.start > a.cursor);
        a.cursor = next ? next.start : a.words.length;
        setCursor(a.cursor);
      } else if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo, togglePause, finish, resumeFromInterrupt, aligners, ranges, cueCards]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const s = r.current;
  const slide = slides[slideIdx];
  const budgetMs = slide.allocatedSec * 1000;
  const slideElapsed = s.slideMs[slideIdx];
  const timeState = classifyTime(slideElapsed, budgetMs);
  const paceState = s.pace.value;
  const paceGlow = PACE_GLOW[paceState];
  const timeGlow = TIME_GLOW[timeState];
  const gazeLost = vision && s.gazeLost.value && !paused;
  const micSilent = speechOk !== false && !paused && !interrupt && performance.now() - s.lastSpeechAt > 8000;
  const totalTarget = slides.reduce((a, x) => a + x.allocatedSec * 1000, 0);

  // Prompter window: active sentence + next sentence.
  const rg = ranges[slideIdx];
  const activeIdx = Math.max(0, rg.findIndex((x) => cursor < x.end));
  const active = rg[activeIdx === -1 ? rg.length - 1 : activeIdx];
  const upcoming = rg[activeIdx + 1];

  return (
    <div className="fixed inset-0 overflow-hidden bg-hud text-white">
      <div className={`glow glow-left ${paceGlow.pulse ? 'glow-pulse' : ''}`} style={{ background: `linear-gradient(to right, ${paceGlow.color}, transparent)`, opacity: paused ? 0 : paceGlow.opacity }} aria-hidden />
      <div className="glow glow-right" style={{ background: `linear-gradient(to left, ${timeGlow.color}, transparent)`, opacity: paused ? 0 : timeGlow.opacity }} aria-hidden />
      <div className="glow glow-top glow-pulse" style={{ background: 'linear-gradient(to bottom, #E5007D, transparent)', display: gazeLost ? 'block' : 'none' }} aria-hidden />

      <div className="mx-auto flex h-full max-w-5xl flex-col px-6">
        {/* Heads-up prompter: pinned just below the webcam so reading reads as eye contact. */}
        <div className="flex min-h-[150px] flex-col items-center pt-[120px] text-center" aria-live="off">
          {interrupt ? (
            <div className="max-w-3xl">
              <div className="font-mono text-xs uppercase tracking-[0.3em] text-pink">{interrupt.persona} interrupts</div>
              <div className="mt-3 text-[28px] font-semibold leading-snug">{interrupt.question}</div>
              <div className="mt-4 text-sm text-white/45">Answer out loud. Press Space to resume your talk.</div>
            </div>
          ) : cueCards ? (
            <ul className="max-w-3xl space-y-2 text-left text-[26px] leading-[1.5]">
              {slide.talkingPoints.map((pt) => {
                const done = coverage(pt, s.spokenOnSlide[slideIdx] + ' ' + interim) >= 0.5;
                return (
                  <li key={pt} className={`prompter-line ${done ? 'text-white/30 line-through decoration-white/20' : 'text-white'}`}>
                    {pt}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="max-w-4xl text-[27px] leading-[1.8]">
              {active && (
                <p className="prompter-line font-medium">
                  {active.words.map((w, i) => {
                    const idx = active.start + i;
                    return (
                      <span key={idx} className={idx < cursor ? 'text-white/35' : 'text-white'}>
                        {w}{' '}
                      </span>
                    );
                  })}
                </p>
              )}
              {upcoming && <p className="prompter-line text-white/40">{upcoming.words.join(' ')}</p>}
              {!active && <p className="text-white/40">End of script for this slide. Press → for the next slide.</p>}
              <div className={`mx-auto mt-2 h-0.5 w-40 transition-colors ${onScript ? 'bg-transparent' : 'bg-yellow/40'}`} title="Ad-lib detected: the prompter is holding position" />
            </div>
          )}
        </div>

        {/* Slide canvas: ambient reference in the lower part of the screen. */}
        <div className="flex flex-1 items-center justify-center py-6">
          <div className="aspect-video w-full max-w-3xl overflow-hidden rounded-sm border border-white/10 bg-hud-2">
            {slide.image ? (
              <img src={slide.image} alt={slide.headline} className="h-full w-full object-contain opacity-85" />
            ) : (
              <div className="flex h-full flex-col justify-center p-10">
                <div className="text-3xl font-black text-white/90">{slide.headline}</div>
                <ul className="mt-5 space-y-2 text-lg text-white/60">
                  {slide.bullets.slice(0, 6).map((b) => (
                    <li key={b}>▪ {b}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="mb-4 flex items-center justify-between gap-4 border-t border-white/10 pt-3 font-mono text-sm text-white/60">
          <div className="flex items-center gap-4">
            <span className="w-20 tabular-nums">{s.wpm ? `${s.wpm} WPM` : '— WPM'}</span>
            {speechOk === false ? (
              <span className="flex items-center gap-1 text-yellow">
                <MicOff size={14} /> no speech engine
              </span>
            ) : micSilent ? (
              <span className="flex items-center gap-1 text-yellow">
                <MicOff size={14} /> mic silent
              </span>
            ) : (
              <Mic size={14} className="text-white/30" />
            )}
          </div>
          <div className="tabular-nums">
            Slide {slideIdx + 1}/{slides.length} ·{' '}
            <span className={timeState === 'OVERRUN' ? 'text-red' : timeState === 'WARNING' ? 'text-yellow' : ''}>
              {formatClock(slideElapsed)} / {formatClock(budgetMs)}
            </span>{' '}
            · {formatClock(s.totalMs)} / {formatClock(totalTarget)}
          </div>
          <div className="flex items-center gap-2">
            {vision && (
              <button type="button" onClick={() => setSelfView((v) => !v)} className="rounded p-1.5 hover:bg-white/10" title="Toggle self view">
                {selfView ? <Video size={16} /> : <VideoOff size={16} />}
              </button>
            )}
            <button type="button" onClick={togglePause} className="rounded p-1.5 hover:bg-white/10" title="Pause (Space)">
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
            <button type="button" onClick={finish} className="flex items-center gap-1 rounded border border-white/20 px-2 py-1 text-white/80 hover:bg-white/10" title="End flight (Esc)">
              <Square size={12} /> Land
            </button>
          </div>
        </div>
      </div>

      {/* Self view is off by default: watching yourself is the fastest route to stage fright. */}
      <video
        ref={videoRef}
        muted
        playsInline
        className={`fixed right-6 top-6 h-24 w-32 rounded-sm border border-white/10 object-cover transition-opacity ${selfView ? 'opacity-80' : 'pointer-events-none opacity-0'}`}
        style={{ transform: 'scaleX(-1)' }}
      />

      {paused && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-hud/85">
          <div className="text-2xl font-bold">Paused</div>
          <div className="mt-2 text-white/50">Space to resume · Esc to land · clock stopped</div>
          <button type="button" onClick={onAbort} className="mt-8 text-sm text-white/40 underline">
            Abort flight (no debrief)
          </button>
        </div>
      )}
      {slideIdx === slides.length - 1 && aligners[slideIdx].done && !paused && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 font-mono text-xs text-white/40">Final slide delivered · press Esc or Land when you are done</div>
      )}
    </div>
  );
}
