import { AUDIENCES } from './audiences';
import { coverage } from './scoring';
import { hasNumber, LIST_MARKER } from './text';
import type { Audience, DefenseQuestion, FlightPlan } from './types';

interface Seed {
  topic: string;
  risk: DefenseQuestion['risk'];
  target: string;
  question: string;
  intent: string;
  strategy: string;
  answer: string;
}

const clean = (s: string) => s.replace(LIST_MARKER, '').replace(/[.;:]$/, '').trim();

/** PREP scaffold. Placeholders mark where the speaker must bring real evidence. */
function prep(point: string, reason: string, example: string, close: string) {
  return `${point} ${reason} ${example} ${close}`;
}

function claimSeeds(plan: FlightPlan, spokenBySlide: string[]): Seed[] {
  const seeds: Seed[] = [];
  for (const s of plan.slides) {
    for (const raw of s.bullets) {
      const b = clean(raw);
      if (!b) continue;
      const where = `Slide ${s.index + 1}`;
      if (/\b(zero|no|never|all|every|100%|none|always)\b/i.test(b)) {
        seeds.push({
          topic: 'Absolute claim',
          risk: 'HIGH',
          target: `${where}: "${b}"`,
          question: `You said "${b}". What breaks that if volume jumps 25% next quarter?`,
          intent: 'Absolutes invite a stress test. They want the boundary where your claim stops being true.',
          strategy: 'Concede the boundary → state the threshold → describe the fallback.',
          answer: prep(
            `That holds up to [threshold].`,
            `Beyond it, [fallback mechanism] takes over, so the downside is contained.`,
            `In [comparable period], we saw [evidence].`,
            `So the claim stands within the range we are planning for.`,
          ),
        });
      } else if (hasNumber(b)) {
        seeds.push({
          topic: 'Metric provenance',
          risk: 'MEDIUM',
          target: `${where}: "${b}"`,
          question: `Where does the number in "${b}" come from, and how confident are you in it?`,
          intent: 'Testing whether the metric is measured, modelled, or hoped for.',
          strategy: 'Source → method → confidence range. Never defend a point estimate you cannot bound.',
          answer: prep(
            `It comes from [source], measured over [period].`,
            `We used [method].`,
            `The realistic range is [low]–[high].`,
            `Even at the low end, the case holds.`,
          ),
        });
      } else if (/\b(q[1-4]|h[12]|week|month|quarter|by (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|launch|rollout|timeline|deadline)\b/i.test(b)) {
        seeds.push({
          topic: 'Timeline risk',
          risk: 'MEDIUM',
          target: `${where}: "${b}"`,
          question: `What is the critical path behind "${b}", and what slips first?`,
          intent: 'Probing for hidden dependencies and whether you have a plan B on dates.',
          strategy: 'Name the one dependency that matters → your mitigation → the date you would escalate.',
          answer: prep(
            `The critical path is [dependency].`,
            `We de-risked it by [mitigation].`,
            `If it slips past [date], we [fallback].`,
            `So the date is protected unless [single trigger] happens.`,
          ),
        });
      }
    }
    const spoken = spokenBySlide[s.index] ?? '';
    const cov = s.talkingPoints.length ? s.talkingPoints.reduce((a, p) => a + coverage(p, spoken), 0) / s.talkingPoints.length : 1;
    if (cov < 0.35 && s.talkingPoints.length) {
      seeds.push({
        topic: 'Skipped content',
        risk: 'HIGH',
        target: `Slide ${s.index + 1}: "${s.headline}"`,
        question: `You moved quickly past "${s.headline}". Walk me through it. Why is it on the slide?`,
        intent: 'A skimmed slide reads as a weak spot. They will go straight to it.',
        strategy: 'Own it: one sentence of purpose, one data point, one implication.',
        answer: prep(`This slide exists because ${clean(s.talkingPoints[0])}.`, `The key data point is [evidence].`, `For you, that means [implication].`, `That is why it matters to the decision.`),
      });
    }
  }
  return seeds;
}

const ARCHETYPE_SEEDS: Record<Audience, Seed[]> = {
  SLT: [
    { topic: 'Strategic priority', risk: 'HIGH', target: 'Overall proposal', question: 'Why solve this now, instead of next half?', intent: 'Testing urgency and opportunity cost against everything else on the roadmap.', strategy: 'Cost of delay → window closing → what you stop doing to fund it.', answer: prep('Waiting costs us [cost of delay] per quarter.', 'The window closes because [external trigger].', 'We fund it by deprioritising [item].', 'Now is the cheapest time to do this.') },
    { topic: 'The ask', risk: 'HIGH', target: 'Closing slide', question: 'What exactly do you need from this room today?', intent: 'SLT wants a decision-shaped request, not an update.', strategy: 'One sentence: decision + resources + date.', answer: 'I need approval for [scope], [resource/budget], starting [date]. Everything else I can handle within my team.' },
    { topic: 'Downside', risk: 'MEDIUM', target: 'Overall proposal', question: 'What is the worst realistic outcome, and how would we know early?', intent: 'Checking you have thought about failure, not just success.', strategy: 'Worst case → leading indicator → kill criterion.', answer: prep('The worst realistic case is [scenario].', 'We would see it first in [leading metric] within [weeks].', 'If it crosses [threshold], we stop.', 'So our maximum exposure is [bounded cost].') },
  ],
  TECH: [
    { topic: 'Trade-offs', risk: 'HIGH', target: 'Architecture', question: 'What did you trade away to get this, and why was that the right call?', intent: 'Engineers distrust designs without visible trade-offs.', strategy: 'Name the rejected option → the criterion that decided it → the cost you accepted.', answer: prep('We chose [option] over [alternative].', 'The deciding factor was [criterion].', 'The cost is [accepted downside], which we mitigate with [measure].', 'At our scale that is the right trade.') },
    { topic: 'Failure modes', risk: 'HIGH', target: 'Architecture', question: 'What happens when the dependency you rely on is down for an hour?', intent: 'Testing resilience and blast radius.', strategy: 'Blast radius → degradation mode → recovery time.', answer: prep('Impact is limited to [scope].', 'We degrade to [fallback behaviour].', 'Recovery is [RTO] with [runbook/automation].', 'No data is lost.') },
    { topic: 'Scalability', risk: 'MEDIUM', target: 'Architecture', question: 'Where does this stop scaling, 10x from here?', intent: 'Checking you know your ceiling.', strategy: 'Ceiling → bottleneck → next step.', answer: prep('The ceiling is around [load].', 'The bottleneck is [component].', 'Past that we would [next step].', 'We are [N]x away from needing it.') },
  ],
  COMMERCIAL: [
    { topic: 'Partner impact', risk: 'HIGH', target: 'Rollout', question: 'What changes for our partners on day one, and who absorbs the friction?', intent: 'They carry the relationship cost of any rollout.', strategy: 'Day-one change → who is affected → how you cushion it.', answer: prep('On day one, partners see [change].', '[Segment] is most affected.', 'We cushion it with [enablement/comms].', 'Net, they gain [benefit] within [time].') },
    { topic: 'Conversion', risk: 'MEDIUM', target: 'Impact', question: 'How confident are you this moves conversion, and not just activity?', intent: 'Separating vanity metrics from revenue.', strategy: 'Leading metric → causal link → evidence.', answer: prep('The metric that moves is [metric].', 'It drives conversion because [mechanism].', 'In [test/market], we saw [result].', 'So we expect [range].') },
    { topic: 'Competition', risk: 'MEDIUM', target: 'Market', question: 'What stops a competitor copying this in a quarter?', intent: 'Testing durability of the advantage.', strategy: 'Moat → time-to-copy → our next move.', answer: prep('The hard part to copy is [moat].', 'It took us [time] and [asset].', 'By then we will have [next step].', 'So the lead compounds.') },
  ],
  FINANCE: [
    { topic: 'Cost exposure', risk: 'HIGH', target: 'Financials', question: 'What happens to the business case if costs come in 15% higher?', intent: 'Testing sensitivity and whether the case survives stress.', strategy: 'Sensitivity → break-even → lever you would pull.', answer: prep('At +15%, payback moves from [x] to [y] months.', 'Break-even holds until [threshold].', 'Our lever is [cost control].', 'The case survives the stress test.') },
    { topic: 'Compliance', risk: 'HIGH', target: 'Risk', question: 'Which regulatory or contractual obligations does this touch, and who signed off?', intent: 'Establishing exposure and accountability.', strategy: 'Obligations → review status → residual risk owner.', answer: prep('This touches [regulation/contract].', '[Team] reviewed it on [date].', 'Residual risk is [item], owned by [owner].', 'Nothing here is outside our current posture.') },
    { topic: 'Payback', risk: 'MEDIUM', target: 'Financials', question: 'What is the payback period, and what assumptions is it most sensitive to?', intent: 'Checking financial rigour.', strategy: 'Payback → top assumption → range.', answer: prep('Payback is [N] months.', 'It is most sensitive to [assumption].', 'Across the plausible range it is [low]–[high] months.', 'Well inside our hurdle rate.') },
  ],
};

export function generateDefense(plan: FlightPlan, spokenBySlide: string[], count = 10): DefenseQuestion[] {
  const personas = AUDIENCES[plan.audience].personas;
  const claims = claimSeeds(plan, spokenBySlide);
  const archetype = ARCHETYPE_SEEDS[plan.audience];
  const others = (Object.keys(ARCHETYPE_SEEDS) as Audience[]).filter((a) => a !== plan.audience).flatMap((a) => ARCHETYPE_SEEDS[a]);

  // Interleave: the audience's own concerns first, then content-specific attacks, then cross-functional ones.
  const ordered: Seed[] = [];
  const pools = [archetype.slice(), claims.filter((c) => c.risk === 'HIGH'), claims.filter((c) => c.risk !== 'HIGH')];
  while (ordered.length < count && pools.some((p) => p.length)) {
    for (const p of pools) {
      const next = p.shift();
      if (next && ordered.length < count) ordered.push(next);
    }
  }
  for (const s of others) if (ordered.length < count) ordered.push(s);

  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return ordered
    .sort((a, b) => rank[a.risk] - rank[b.risk])
    .map((s, i) => ({
      id: `q${String(i + 1).padStart(2, '0')}`,
      persona: personas[i % personas.length],
      topic: s.topic,
      risk: s.risk,
      question: s.question,
      target: s.target,
      intent: s.intent,
      strategy: s.strategy,
      modelAnswer: s.answer,
    }));
}

/** Question fired mid-flight in Hostile Defense mode, tied to the current slide. */
export function interruptionFor(plan: FlightPlan, slideIndex: number): { persona: string; question: string } {
  const qs = generateDefense({ ...plan, slides: [plan.slides[slideIndex]] }, [plan.slides[slideIndex].script], 4);
  const pick = qs.find((q) => q.target.startsWith(`Slide ${slideIndex + 1}`)) ?? qs[0];
  return { persona: pick.persona, question: pick.question };
}
