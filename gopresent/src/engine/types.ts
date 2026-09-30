export type Audience = 'SLT' | 'TECH' | 'COMMERCIAL' | 'FINANCE';
export type Pillar = 'Growth' | 'Operational Efficiency' | 'Innovation' | 'Resilience';
export type ScriptMode = 'SYNTHESIZED' | 'EMBEDDED_NOTES' | 'CUE_CARDS';
export type PracticeMode = 'AUDIO_ONLY' | 'FULL_SIM' | 'HOSTILE';
export type EngineSource = 'local' | 'ai';

/** A slide as extracted from the source deck, before any coaching logic runs. */
export interface SourceSlide {
  index: number;
  title: string;
  bullets: string[];
  notes: string;
  /** Rendered page image (PDF only), as a data URL. */
  image?: string;
}

export interface SourceDeck {
  title: string;
  kind: 'pdf' | 'pptx' | 'text' | 'sample';
  slides: SourceSlide[];
}

export interface FlightOverrides {
  targetDurationSec: number | null;
  depth: number | null;
  scriptMode: ScriptMode;
  qaBuffer: boolean;
  /** Free-text objectives, one per line. Empty → inferred from the deck. */
  objectives: string;
}

export interface InferredContext {
  slideCount: number;
  recommendedDurationSec: number;
  pillar: Pillar;
  depth: number;
  wordCount: number;
}

export interface PlannedSlide {
  index: number;
  headline: string;
  bullets: string[];
  image?: string;
  script: string;
  talkingPoints: string[];
  hook: string;
  allocatedSec: number;
}

export interface FlightPlan {
  flightId: string;
  deckTitle: string;
  audience: Audience;
  pillar: Pillar;
  depth: number;
  targetDurationSec: number;
  qaBufferSec: number;
  scriptMode: ScriptMode;
  objectives: string[];
  slides: PlannedSlide[];
  /** Pre-flight diagnostic: non-blocking gaps worth fixing before the room. */
  flightChecks: string[];
  source: EngineSource;
}

export interface SpokenSegment {
  text: string;
  tMs: number;
  slideIndex: number;
}

export interface GazeSample {
  tMs: number;
  yaw: number;
  pitch: number;
  aligned: boolean;
}

export interface Interruption {
  slideIndex: number;
  question: string;
  answer: string;
}

export interface FlightRecording {
  flightId: string;
  startedAt: number;
  mode: PracticeMode;
  /** Speaking time, excluding hostile-mode interruptions. */
  durationMs: number;
  segments: SpokenSegment[];
  slideMs: number[];
  gaze: GazeSample[] | null;
  wpmSeries: { tMs: number; wpm: number }[];
  interruptions: Interruption[];
}

export interface DimensionScores {
  time: number;
  align: number;
  persuade: number;
  rhythm: number;
  /** null when no camera was used (Audio-Only mode); weight is redistributed. */
  gaze: number | null;
}

export type ObjectiveStatus = 'MET' | 'PARTIAL' | 'NOT_MET';

export interface ObjectiveCheck {
  objective: string;
  status: ObjectiveStatus;
  evidence?: string;
}

export type RemediationCategory =
  | 'HEDGE_AND_UNCERTAINTY'
  | 'DIMINISHER'
  | 'DEFENSIVE_APOLOGY'
  | 'FILLER'
  | 'BURIED_LEAD';

export interface Remediation {
  id: string;
  slideIndex: number;
  tMs: number;
  category: RemediationCategory;
  spoken: string;
  executive: string;
  rationale: string;
}

export interface DefenseQuestion {
  id: string;
  persona: string;
  topic: string;
  risk: 'HIGH' | 'MEDIUM' | 'LOW';
  question: string;
  target: string;
  intent: string;
  strategy: string;
  modelAnswer: string;
}

export interface DeliveryMetrics {
  words: number;
  avgWpm: number;
  fillerCount: number;
  fillerPer100: number;
  totalMs: number;
  targetMs: number;
}

export interface Debrief {
  flightId: string;
  gei: number;
  dims: DimensionScores;
  metrics: DeliveryMetrics;
  slideVariance: { index: number; headline: string; allocatedMs: number; actualMs: number }[];
  summary: string;
  strengths: string[];
  risks: string[];
  objectives: ObjectiveCheck[];
  remediations: Remediation[];
  defense: DefenseQuestion[];
  auditSource: EngineSource;
  defenseSource: EngineSource;
}

export interface HistoryEntry {
  flightId: string;
  at: number;
  deckTitle: string;
  audience: Audience;
  mode: PracticeMode;
  gei: number;
  dims: DimensionScores;
  avgWpm: number;
  fillerPer100: number;
}
