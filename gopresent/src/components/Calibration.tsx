import { ArrowLeft, Camera, Mic, ShieldCheck, Swords, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FlightPlan, PracticeMode } from '../engine/types';
import { openMedia, type MediaHandles } from '../services/media';
import { detectSpeech, type SpeechPrivacy } from '../services/speech';
import { Btn, Card } from './ui';

const MODES: { id: PracticeMode; label: string; icon: typeof Mic; body: string; when: string }[] = [
  { id: 'AUDIO_ONLY', label: 'Audio only', icon: Mic, body: 'No camera. Voice, pace, fillers and timing.', when: 'Early rehearsals' },
  { id: 'FULL_SIM', label: 'Full simulator', icon: Camera, body: 'Adds camera-based eye contact tracking.', when: 'Dress rehearsal' },
  { id: 'HOSTILE', label: 'Hostile defense', icon: Swords, body: 'Stakeholders interrupt you with hard questions mid-flight.', when: 'Final prep before the room' },
];

export function Calibration({ plan, onReady, onCancel }: { plan: FlightPlan; onReady: (m: PracticeMode) => void; onCancel: () => void }) {
  const [mode, setMode] = useState<PracticeMode>('AUDIO_ONLY');
  const [media, setMedia] = useState<MediaHandles | null>(null);
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [speech, setSpeech] = useState<SpeechPrivacy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRef = useRef<MediaHandles | null>(null);

  useEffect(() => {
    void detectSpeech().then(setSpeech);
    return () => mediaRef.current?.stop();
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !media || !media.stream.getVideoTracks().length) return;
    v.srcObject = media.stream;
    void v.play().catch(() => undefined);
  }, [media]);

  useEffect(() => {
    if (!media) return;
    let raf = 0;
    const loop = () => {
      const l = media.level();
      setLevel(l);
      setPeak((p) => Math.max(p * 0.995, l));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [media]);

  const check = async (m: PracticeMode) => {
    setError(null);
    setNotice(null);
    mediaRef.current?.stop();
    const wantsVideo = m !== 'AUDIO_ONLY';
    try {
      const h = await openMedia(wantsVideo);
      mediaRef.current = h;
      setMedia(h);
    } catch (e) {
      if (wantsVideo) {
        // Camera blocked or missing: degrade the mode instead of blocking the flight.
        try {
          const h = await openMedia(false);
          mediaRef.current = h;
          setMedia(h);
          setMode('AUDIO_ONLY');
          setNotice('Camera unavailable, so this flight is Audio only. You can still rehearse everything except eye contact.');
          return;
        } catch {
          /* fall through to mic error */
        }
      }
      setError(e instanceof Error && e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it in the address bar, then try again.' : 'No microphone found. Plug one in and try again.');
    }
  };

  const choose = (m: PracticeMode) => {
    setMode(m);
    if (media) void check(m);
  };

  const launch = () => {
    setCount(3);
    let n = 3;
    const t = setInterval(() => {
      n -= 1;
      if (n === 0) {
        clearInterval(t);
        mediaRef.current?.stop();
        mediaRef.current = null;
        onReady(mode);
      } else setCount(n);
    }, 800);
  };

  if (count !== null) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-hud text-white">
        <div className="font-mono text-9xl font-bold tabular-nums">{count}</div>
        <div className="mt-6 text-white/50">Look at your camera. The script appears just below it.</div>
      </div>
    );
  }

  const micOk = peak > 0.35;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <button type="button" onClick={onCancel} className="mb-4 inline-flex items-center gap-1 text-sm font-bold">
        <ArrowLeft size={16} /> Back to flight plan
      </button>
      <h1 className="mb-1 text-3xl font-black">Pre-flight check</h1>
      <p className="mb-6 text-black/60">
        {plan.deckTitle} · {plan.slides.length} slides
      </p>

      <Card title="Choose your practice mode" accent="var(--color-pink)">
        <div className="grid gap-3 sm:grid-cols-3">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => choose(m.id)} className={`brutal-btn p-3 text-left ${mode === m.id ? 'bg-ink text-white' : 'bg-white'}`}>
              <m.icon size={20} />
              <div className="mt-2 font-black">{m.label}</div>
              <div className={`text-xs ${mode === m.id ? 'text-white/70' : 'text-black/60'}`}>{m.body}</div>
              <div className="mt-2 text-[10px] font-bold uppercase tracking-wider opacity-60">{m.when}</div>
            </button>
          ))}
        </div>
      </Card>

      <Card title="Devices" accent="var(--color-blue)" className="mt-6">
        {!media ? (
          <Btn tone="blue" onClick={() => void check(mode)}>
            <Mic size={16} /> Check {mode === 'AUDIO_ONLY' ? 'microphone' : 'microphone & camera'}
          </Btn>
        ) : (
          <div>
            <div>
              <div className="mb-1 text-sm font-bold">Say a sentence at your presenting volume</div>
              <div className="h-5 w-full border-3 border-black bg-cream">
                <div className="h-full transition-[width] duration-75" style={{ width: `${level * 100}%`, background: micOk ? 'var(--color-green)' : 'var(--color-yellow)' }} />
              </div>
              <div className="mt-1 text-xs font-bold">{micOk ? 'Mic level good.' : 'Waiting for your voice…'}</div>
            </div>
          </div>
        )}
        <video ref={videoRef} muted playsInline className={`mt-4 h-28 w-40 border-3 border-black bg-black object-cover ${!media || mode === 'AUDIO_ONLY' ? 'hidden' : ''}`} style={{ transform: 'scaleX(-1)' }} />
        {notice && <p className="mt-3 border-l-4 border-yellow pl-3 text-sm font-semibold">{notice}</p>}
        {error && (
          <p className="mt-3 flex gap-2 text-sm font-semibold text-red">
            <TriangleAlert size={16} /> {error}
          </p>
        )}
        <div className="mt-4 flex gap-2 border-t-2 border-black/10 pt-3 text-xs">
          <ShieldCheck size={16} className="shrink-0 text-green" />
          <span>
            {speech === 'on-device' && 'Speech recognition runs on this device. No audio leaves your computer.'}
            {speech === 'browser-cloud' && 'Speech is transcribed by your browser’s speech service, which may process audio in the cloud (Chrome uses Google). GoPresent never stores audio.'}
            {speech === 'unsupported' && 'This browser has no speech recognition. The prompter will advance with ↓ / Space, and the debrief will only cover timing. Use Chrome or Edge for full coaching.'}
            {speech === null && 'Checking speech recognition…'}
            {mode !== 'AUDIO_ONLY' && ' Camera frames are analysed in memory and never recorded.'}
          </span>
        </div>
      </Card>

      <div className="mt-6 flex justify-end">
        <Btn tone="pink" className="px-8 py-3 text-lg" disabled={!media} onClick={launch}>
          Ready: begin countdown
        </Btn>
      </div>
    </div>
  );
}
