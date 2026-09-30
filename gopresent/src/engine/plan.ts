import { AUDIENCES } from './audiences';
import { clamp, contentWords, LIST_MARKER, hasNumber, splitSentences, tokenize, uid, wordCount } from './text';
import type {
  Audience,
  FlightOverrides,
  FlightPlan,
  InferredContext,
  Pillar,
  PlannedSlide,
  SourceDeck,
  SourceSlide,
} from './types';

export const TARGET_WPM = 140;

const PILLAR_LEXICON: Record<Pillar, string[]> = {
  Growth: ['growth', 'revenue', 'bookings', 'conversion', 'market', 'expand', 'expansion', 'acquisition', 'gmv', 'share', 'demand', 'customers', 'upsell', 'launch'],
  'Operational Efficiency': ['efficiency', 'automation', 'automate', 'cost', 'costs', 'savings', 'hours', 'headcount', 'manual', 'throughput', 'productivity', 'opex', 'streamline', 'reduce', 'reduction'],
  Innovation: ['ai', 'llm', 'model', 'prototype', 'new', 'innovation', 'experiment', 'pilot', 'platform', 'capability', 'personalization', 'machine', 'learning'],
  Resilience: ['risk', 'resilience', 'reliability', 'outage', 'incident', 'compliance', 'security', 'fallback', 'redundancy', 'sla', 'uptime', 'recovery', 'audit', 'regulation'],
};

const TECH_LEXICON = new Set([
  'api', 'apis', 'latency', 'architecture', 'p99', 'p95', 'schema', 'pipeline', 'kubernetes', 'k8s', 'sql', 'database',
  'throughput', 'microservice', 'microservices', 'cache', 'queue', 'kafka', 'deployment', 'infra', 'infrastructure',
  'model', 'inference', 'embedding', 'cluster', 'sdk', 'endpoint', 'rpc', 'grpc', 'async', 'shard', 'replica', 'ci',
  'observability', 'terraform', 'algorithm', 'dataset', 'etl', 'websocket', 'vector', 'gpu',
]);

function slideText(s: SourceSlide): string {
  return [s.title, ...s.bullets, s.notes].join(' ');
}

export function inferContext(deck: SourceDeck, audience: Audience): InferredContext {
  const text = deck.slides.map(slideText).join(' ');
  const words = tokenize(text);
  const wordCountTotal = words.length;

  const scores = (Object.keys(PILLAR_LEXICON) as Pillar[]).map((p) => {
    const lex = new Set(PILLAR_LEXICON[p]);
    return { p, n: words.filter((w) => lex.has(w)).length };
  });
  scores.sort((a, b) => b.n - a.n);
  const pillar: Pillar = scores[0].n > 0 ? scores[0].p : 'Operational Efficiency';

  const techHits = words.filter((w) => TECH_LEXICON.has(w)).length;
  const techPer100 = wordCountTotal ? (techHits / wordCountTotal) * 100 : 0;
  const bulletsPerSlide = deck.slides.reduce((n, s) => n + s.bullets.length, 0) / Math.max(1, deck.slides.length);
  const depth = clamp(Math.round(1 + techPer100 / 1.5 + (bulletsPerSlide > 5 ? 1 : 0)), 1, 5);

  const profile = AUDIENCES[audience];
  // Dense slides take longer to talk through; sparse title/section slides take less.
  const minutes = deck.slides.reduce((m, s) => {
    const density = wordCount(s.bullets.join(' '));
    const factor = density < 8 ? 0.5 : density > 60 ? 1.3 : 1;
    return m + profile.minutesPerSlide * factor;
  }, 0);
  const recommendedDurationSec = clamp(Math.round((minutes * 60) / 30) * 30, 180, 3600);

  return { slideCount: deck.slides.length, recommendedDurationSec, pillar, depth, wordCount: wordCountTotal };
}

/** Splits the speaking budget across slides in proportion to how much there is to say. */
export function allocateTime(slides: { bullets: string[]; script: string }[], speakingSec: number): number[] {
  const weights = slides.map((s) => Math.max(25, wordCount(s.script) || wordCount(s.bullets.join(' ')) * 2.5));
  const total = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / total) * speakingSec);
  const rounded = raw.map((r) => Math.max(10, Math.round(r / 5) * 5));
  // Absorb rounding drift into the heaviest slide so the budget sums exactly.
  const drift = speakingSec - rounded.reduce((a, b) => a + b, 0);
  const heaviest = raw.indexOf(Math.max(...raw));
  rounded[heaviest] = Math.max(10, rounded[heaviest] + drift);
  return rounded;
}

function asSentence(bullet: string): string {
  const b = bullet.replace(LIST_MARKER, '').trim();
  if (!b) return '';
  const cap = b[0].toUpperCase() + b.slice(1);
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
}

function pickHookBullet(slide: SourceSlide): string | undefined {
  return slide.bullets.find(hasNumber) ?? slide.bullets[0];
}

const TRANSITIONS = [
  'Which brings us to',
  'Now, the next piece:',
  'Building on that,',
  'Here is where it gets concrete:',
  'Let me move to',
];

export function synthesizeScript(slide: SourceSlide, position: number, total: number, audience: Audience): string {
  const title = slide.title.replace(/[.:]$/, '');
  const sentences: string[] = [];
  const hook = pickHookBullet(slide);
  const rest = slide.bullets.filter((b) => b !== hook);

  if (position === 0) {
    if (audience === 'SLT' && hook) sentences.push(`Let me start with the bottom line. ${asSentence(hook)}`);
    else sentences.push(`Today I want to walk you through ${title.toLowerCase()}.`);
    if (hook && audience !== 'SLT') sentences.push(asSentence(hook));
  } else {
    sentences.push(`${TRANSITIONS[position % TRANSITIONS.length]} ${title.toLowerCase()}.`);
    if (hook) sentences.push(asSentence(hook));
  }
  for (const b of rest) sentences.push(asSentence(b));

  if (position === total - 1) {
    sentences.push(
      audience === 'SLT'
        ? 'So my ask today is simple: a decision on this, and I would like it before we leave the room.'
        : 'That is the proposal. I would like to open it up for your questions.',
    );
  }
  return sentences.filter(Boolean).join(' ');
}

function hookFor(slide: SourceSlide, audience: Audience): string {
  const numeric = slide.bullets.find(hasNumber);
  if (numeric) return `Lead with the number: "${numeric.trim()}". Say it before any context.`;
  switch (audience) {
    case 'SLT':
      return 'No number on this slide. Say the business outcome in one sentence before you explain anything.';
    case 'TECH':
      return 'Name the trade-off you made here and what you gave up.';
    case 'COMMERCIAL':
      return 'Say what changes for partners or customers on day one.';
    case 'FINANCE':
      return 'State the cost, the payback period and the downside you are protecting against.';
  }
}

function talkingPointsFor(slide: SourceSlide): string[] {
  const pts = slide.bullets.length ? slide.bullets : splitSentences(slide.notes).slice(0, 3);
  return pts.slice(0, 4).map((p) => p.replace(LIST_MARKER, '').trim()).filter(Boolean);
}

/** Pre-flight diagnostic: surfaced as optional checks, never as a gate before speaking. */
export function flightChecks(deck: SourceDeck, audience: Audience): string[] {
  const checks: string[] = [];
  const all = deck.slides;
  const numericSlides = all.filter((s) => s.bullets.some(hasNumber)).length;
  if (numericSlides === 0) checks.push('No slide contains a number. Every claim will be read as an opinion. Quantify at least your headline impact.');
  const crowded = all.filter((s) => s.bullets.length > 6);
  if (crowded.length) checks.push(`Slide ${crowded.map((s) => s.index + 1).join(', ')} has more than 6 bullets. The room will read instead of listening.`);
  const last = all[all.length - 1];
  if (last && !/\b(ask|decision|approve|approval|next steps?|recommend|request|sign[- ]off)\b/i.test(slideText(last))) {
    checks.push('The final slide has no explicit ask or next step. Close with the decision you need.');
  }
  if (audience === 'SLT' && all[0] && !all[0].bullets.some(hasNumber) && all.length > 1 && !all[1].bullets.some(hasNumber)) {
    checks.push('SLT audience: the impact number does not appear in the first two slides. Move it forward.');
  }
  const vague = all.flatMap((s) => s.bullets.filter((b) => /\b(significant|substantial|improve[sd]?|better|many|various|several)\b/i.test(b) && !hasNumber(b)).map((b) => ({ s, b })));
  if (vague.length) checks.push(`Unquantified claim on slide ${vague[0].s.index + 1}: "${vague[0].b.trim()}". Expect "by how much?".`);
  return checks;
}

export function objectivesFromDeck(deck: SourceDeck): string[] {
  const candidates = deck.slides.flatMap((s) => s.bullets.filter(hasNumber));
  const picked = (candidates.length ? candidates : deck.slides.slice(1).map((s) => s.title)).slice(0, 3);
  return picked.map((p) => p.replace(LIST_MARKER, '').trim()).filter(Boolean);
}

export function buildPlan(deck: SourceDeck, audience: Audience, overrides: FlightOverrides): FlightPlan {
  const ctx = inferContext(deck, audience);
  const profile = AUDIENCES[audience];
  const targetDurationSec = overrides.targetDurationSec ?? ctx.recommendedDurationSec;
  const qaBufferSec = overrides.qaBuffer ? Math.round(targetDurationSec * profile.qaShare) : 0;
  const speakingSec = targetDurationSec - qaBufferSec;

  const drafts = deck.slides.map((s, i) => {
    let script: string;
    if (overrides.scriptMode === 'EMBEDDED_NOTES' && s.notes.trim()) script = s.notes.trim();
    else if (overrides.scriptMode === 'CUE_CARDS') script = s.bullets.map(asSentence).join(' ') || s.title;
    else script = synthesizeScript(s, i, deck.slides.length, audience);
    return { s, script };
  });
  const budgets = allocateTime(drafts.map((d) => ({ bullets: d.s.bullets, script: d.script })), speakingSec);

  const slides: PlannedSlide[] = drafts.map(({ s, script }, i) => ({
    index: i,
    headline: s.title,
    bullets: s.bullets,
    image: s.image,
    script,
    talkingPoints: talkingPointsFor(s),
    hook: hookFor(s, audience),
    allocatedSec: budgets[i],
  }));

  const objectives = overrides.objectives.trim()
    ? overrides.objectives.split('\n').map((o) => o.trim()).filter(Boolean)
    : objectivesFromDeck(deck);

  return {
    flightId: uid('fl'),
    deckTitle: deck.title,
    audience,
    pillar: ctx.pillar,
    depth: overrides.depth ?? ctx.depth,
    targetDurationSec,
    qaBufferSec,
    scriptMode: overrides.scriptMode,
    objectives,
    slides,
    flightChecks: flightChecks(deck, audience),
    source: 'local',
  };
}

/** Keywords used to verify a talking point was actually said. */
export function keywordsFor(text: string): string[] {
  return Array.from(new Set(contentWords(text)));
}
