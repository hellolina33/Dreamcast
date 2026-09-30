// Minimal Web Speech API typings (not in lib.dom).
interface SRAlternative {
  transcript: string;
}
interface SRResult {
  isFinal: boolean;
  0: SRAlternative;
}
interface SREvent {
  resultIndex: number;
  results: ArrayLike<SRResult>;
}
interface SRInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  processLocally?: boolean;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface SRConstructor {
  new (): SRInstance;
  available?: (opts: { langs: string[]; processLocally: boolean }) => Promise<string>;
}

export type SpeechPrivacy = 'on-device' | 'browser-cloud' | 'unsupported';

function ctor(): SRConstructor | null {
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Where recognition runs matters for the privacy promise. Chrome's default
 * Web Speech service streams audio to Google; newer Chrome can run it on-device.
 */
export async function detectSpeech(lang = 'en-US'): Promise<SpeechPrivacy> {
  const C = ctor();
  if (!C) return 'unsupported';
  try {
    if (C.available && (await C.available({ langs: [lang], processLocally: true })) === 'available') return 'on-device';
  } catch {
    /* older browsers: fall through */
  }
  return 'browser-cloud';
}

export interface SpeechCallbacks {
  /** Current in-progress utterance (replaces the previous interim). */
  onInterim: (text: string) => void;
  /** A finalised utterance. */
  onFinal: (text: string) => void;
  onError?: (error: string) => void;
}

export class SpeechEngine {
  private rec: SRInstance | null = null;
  private running = false;

  constructor(private cb: SpeechCallbacks, private lang = 'en-US', private privacy: SpeechPrivacy = 'browser-cloud') {}

  start() {
    const C = ctor();
    if (!C) {
      this.cb.onError?.('unsupported');
      return;
    }
    this.running = true;
    const rec = new C();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = this.lang;
    if (this.privacy === 'on-device') rec.processLocally = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.cb.onFinal(r[0].transcript.trim());
        else interim += r[0].transcript;
      }
      this.cb.onInterim(interim.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') this.running = false;
      this.cb.onError?.(e.error);
    };
    // Chrome ends continuous sessions after silence or ~60s; keep it alive while in flight.
    rec.onend = () => {
      if (this.running) {
        try {
          rec.start();
        } catch {
          /* already started */
        }
      }
    };
    this.rec = rec;
    rec.start();
  }

  stop() {
    this.running = false;
    this.rec?.stop();
    this.rec = null;
  }
}
