import { describe, expect, it } from 'vitest';
import { ScriptAligner } from '../src/engine/align';
import { buildLocalDebrief } from '../src/engine/debrief';
import { generateDefense } from '../src/engine/defense';
import { transition, type Phase } from '../src/engine/machine';
import { classifyPace, classifyTime, Debounced, findFillers, PaceMeter } from '../src/engine/pace';
import { parseTextDeck } from '../src/engine/parseText';
import { allocateTime, buildPlan, inferContext } from '../src/engine/plan';
import { detectRemediations, rewriteExecutive } from '../src/engine/remediation';
import { SAMPLE_OUTLINE } from '../src/engine/sample';
import { computeGEI, scoreGaze, scorePersuasion, scoreRhythm, scoreTime } from '../src/engine/scoring';
import type { FlightOverrides, FlightRecording } from '../src/engine/types';

const DEFAULTS: FlightOverrides = { targetDurationSec: null, depth: null, scriptMode: 'SYNTHESIZED', qaBuffer: false, objectives: '' };

describe('parseTextDeck', () => {
  it('splits markdown headings into slides with bullets and notes', () => {
    const deck = parseTextDeck(SAMPLE_OUTLINE);
    expect(deck.slides).toHaveLength(5);
    expect(deck.slides[0].title).toBe('Q3 Automation Velocity: Support Routing');
    expect(deck.slides[0].bullets).toHaveLength(3);
    expect(deck.slides[0].notes).toMatch(/Good morning/);
  });

  it('falls back to blank-line blocks', () => {
    const deck = parseTextDeck('Intro\n- one\n\nSecond\n- two\n- three');
    expect(deck.slides.map((s) => s.title)).toEqual(['Intro', 'Second']);
    expect(deck.slides[1].bullets).toEqual(['two', 'three']);
  });
});

describe('plan inference', () => {
  const deck = parseTextDeck(SAMPLE_OUTLINE);

  it('infers a pillar and a duration from content', () => {
    const ctx = inferContext(deck, 'SLT');
    expect(ctx.pillar).toBe('Operational Efficiency');
    expect(ctx.recommendedDurationSec).toBeGreaterThanOrEqual(180);
    expect(ctx.depth).toBeGreaterThanOrEqual(1);
    expect(ctx.depth).toBeLessThanOrEqual(5);
  });

  it('allocates a budget that sums exactly to the speaking time', () => {
    const budgets = allocateTime([{ bullets: ['a'], script: 'x '.repeat(10) }, { bullets: ['b'], script: 'y '.repeat(200) }, { bullets: [], script: '' }], 300);
    expect(budgets.reduce((a, b) => a + b, 0)).toBe(300);
    expect(budgets[1]).toBeGreaterThan(budgets[0]);
  });

  it('reserves a Q&A buffer and never fabricates objectives', () => {
    const plan = buildPlan(deck, 'SLT', { ...DEFAULTS, qaBuffer: true, targetDurationSec: 600 });
    expect(plan.qaBufferSec).toBe(180);
    expect(plan.slides.reduce((a, s) => a + s.allocatedSec, 0)).toBe(420);
    expect(plan.objectives.length).toBeGreaterThan(0);
    for (const o of plan.objectives) expect(SAMPLE_OUTLINE).toContain(o);
  });

  it('uses speaker notes when asked', () => {
    const plan = buildPlan(deck, 'TECH', { ...DEFAULTS, scriptMode: 'EMBEDDED_NOTES' });
    expect(plan.slides[0].script).toMatch(/^Good morning/);
  });

  it('SLT scripts lead with the number', () => {
    const plan = buildPlan(deck, 'SLT', DEFAULTS);
    expect(plan.slides[0].script).toMatch(/bottom line.*70%/);
  });
});

describe('ScriptAligner', () => {
  const script = 'In Q3 our automated routing absorbed seventy percent of tier two tickets and saved four thousand agent hours without adding headcount';

  it('advances on matching speech', () => {
    const a = new ScriptAligner(script);
    a.update('in q3 our automated');
    expect(a.cursor).toBe(4);
    a.update('in q3 our automated routing absorbed seventy');
    expect(a.cursor).toBe(7);
  });

  it('holds position while the speaker ad-libs', () => {
    const a = new ScriptAligner(script);
    a.update('in q3 our automated routing');
    const before = a.cursor;
    const s = a.update('and honestly that surprised all of us');
    expect(s.onScript).toBe(false);
    expect(a.cursor).toBe(before);
  });

  it('snaps forward when the speaker skips ahead', () => {
    const a = new ScriptAligner(script);
    a.update('in q3');
    a.update('saved four thousand agent hours');
    expect(a.cursor).toBe(script.split(' ').indexOf('hours') + 1);
  });

  it('tolerates recogniser typos', () => {
    const a = new ScriptAligner(script);
    a.update('in q3 our automatic routing');
    expect(a.cursor).toBe(5);
  });
});

describe('pace + fillers', () => {
  it('computes rolling WPM', () => {
    const m = new PaceMeter(15000);
    for (let t = 0; t <= 15000; t += 1000) m.push(t, 2.5);
    expect(m.wpm(15000)).toBeGreaterThan(140);
    expect(m.wpm(15000)).toBeLessThan(170);
  });

  it('classifies pace and slide time', () => {
    expect(classifyPace(140)).toBe('OPTIMAL');
    expect(classifyPace(170)).toBe('RUSHING');
    expect(classifyPace(200)).toBe('CRITICAL');
    expect(classifyTime(90, 100)).toBe('WARNING');
    expect(classifyTime(101, 100)).toBe('OVERRUN');
  });

  it('debounces state changes', () => {
    const d = new Debounced('OPTIMAL', 3000);
    expect(d.next('RUSHING', 0)).toBe('OPTIMAL');
    expect(d.next('RUSHING', 2000)).toBe('OPTIMAL');
    expect(d.next('RUSHING', 3100)).toBe('RUSHING');
  });

  it('finds unambiguous fillers but not every "like"', () => {
    expect(findFillers('Um, so we, like, basically shipped it, you know.')).toHaveLength(4);
    expect(findFillers('We would like to ship it.')).toHaveLength(0);
  });
});

describe('remediation', () => {
  it('strips hedges without inventing numbers', () => {
    const out = rewriteExecutive('I kind of think we might see some efficiency improvements here.');
    expect(out).not.toMatch(/kind of|think|might/i);
    expect(out).toMatch(/\[X%\]/);
    expect(out).not.toMatch(/14%/);
  });

  it('turns an apology into a redirect', () => {
    expect(rewriteExecutive('Sorry, this slide is a bit messy.')).toMatch(/Focus on/);
  });

  it('detects and ranks categories', () => {
    const rems = detectRemediations([
      { text: 'We just wanted to give a quick update on the numbers here. Sorry if this slide is a bit confusing for everyone.', tMs: 1000, slideIndex: 0 },
      { text: 'I think we might hit the target by March next year.', tMs: 5000, slideIndex: 1 },
    ]);
    expect(rems[0].category).toBe('DEFENSIVE_APOLOGY');
    expect(rems.map((r) => r.category)).toContain('HEDGE_AND_UNCERTAINTY');
  });
});

describe('scoring', () => {
  it('rewards on-budget delivery and penalises overrun more than underrun', () => {
    expect(scoreTime([60000, 60000], [60000, 60000])).toBe(100);
    expect(scoreTime([72000, 72000], [60000, 60000])).toBeLessThan(scoreTime([48000, 48000], [60000, 60000]));
  });

  it('scores rhythm around 140 WPM', () => {
    expect(scoreRhythm(140, [138, 142, 140], 0)).toBeGreaterThan(95);
    expect(scoreRhythm(200, [200, 210, 190], 6)).toBeLessThan(50);
  });

  it('scores quantified assertive speech above hedged speech', () => {
    const strong = scorePersuasion('Routing cuts first response time by 70% this quarter. We recommend expanding it to billing in Q4.');
    const weak = scorePersuasion('I think we might maybe see some improvement here. Hopefully it sort of works out for us.');
    expect(strong).toBeGreaterThan(weak + 30);
  });

  it('skips gaze when not measured and renormalises weights', () => {
    expect(scoreGaze([])).toBeNull();
    expect(computeGEI({ time: 80, align: 80, persuade: 80, rhythm: 80, gaze: null })).toBe(80);
  });
});

describe('debrief + defense', () => {
  const deck = parseTextDeck(SAMPLE_OUTLINE);
  const plan = buildPlan(deck, 'FINANCE', { ...DEFAULTS, targetDurationSec: 300 });

  it('generates exactly 10 grounded questions', () => {
    const qs = generateDefense(plan, plan.slides.map((s) => s.script));
    expect(qs).toHaveLength(10);
    expect(qs.some((q) => q.question.includes('Zero headcount'))).toBe(true);
    expect(qs[0].risk).toBe('HIGH');
  });

  it('builds a full local debrief from a recording', () => {
    const rec: FlightRecording = {
      flightId: plan.flightId,
      startedAt: 0,
      mode: 'AUDIO_ONLY',
      durationMs: 300000,
      segments: plan.slides.map((s, i) => ({ text: s.script, tMs: i * 60000, slideIndex: i })),
      slideMs: plan.slides.map((s) => s.allocatedSec * 1000),
      gaze: null,
      wpmSeries: [{ tMs: 0, wpm: 140 }],
      interruptions: [],
    };
    const d = buildLocalDebrief(plan, rec);
    expect(d.dims.gaze).toBeNull();
    expect(d.dims.time).toBe(100);
    expect(d.dims.align).toBeGreaterThan(80);
    expect(d.gei).toBeGreaterThan(0);
    expect(d.defense).toHaveLength(10);
  });
});

describe('session machine', () => {
  it('follows the happy path and ignores out-of-order events', () => {
    const deck = parseTextDeck(SAMPLE_OUTLINE);
    const plan = buildPlan(deck, 'SLT', DEFAULTS);
    let s: Phase = { name: 'IDLE' };
    s = transition(s, { type: 'START' });
    expect(s.name).toBe('IDLE');
    s = transition(s, { type: 'PARSE_STARTED' });
    s = transition(s, { type: 'PLAN_READY', deck, plan });
    s = transition(s, { type: 'START' });
    expect(s.name).toBe('CALIBRATING');
    s = transition(s, { type: 'DEVICES_OK', mode: 'AUDIO_ONLY' });
    expect(s.name).toBe('IN_FLIGHT');
    s = transition(s, { type: 'CANCEL' });
    expect(s.name).toBe('READY');
  });
});

describe('regressions', () => {
  it('keeps numbers that start a bullet', () => {
    const deck = parseTextDeck('# Impact\n- 4,000 agent hours saved\n- 2. numbered item');
    const plan = buildPlan(deck, 'SLT', DEFAULTS);
    expect(plan.objectives).toContain('4,000 agent hours saved');
    expect(plan.slides[0].script).toContain('4,000 agent hours saved');
  });

  it('does not leave dangling punctuation after stripping a trailing hedge', () => {
    expect(rewriteExecutive('We will see some efficiency improvements here, hopefully.')).not.toMatch(/,\./);
  });
});
