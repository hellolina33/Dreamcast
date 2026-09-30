import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import {
  AuditResponseSchema,
  DefenseResponseSchema,
  ScriptResponseSchema,
  type AuditRequest,
  type ScriptRequest,
} from '../src/engine/aiContract';
import { AUDIENCES } from '../src/engine/audiences';

const MODEL = process.env.GOPRESENT_MODEL ?? 'claude-opus-5-5';

export function aiEnabled(): boolean {
  if (process.env.GOPRESENT_AI === 'off') return false;
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.GOPRESENT_AI === 'on');
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 90_000, maxRetries: 1 }));

const SYSTEM = `You are GoPresent, an executive presentation coach for professionals preparing for high-stakes meetings.

Voice: direct, specific, boardroom-calibrated. Critique the delivery, never the person. Every piece of feedback must be a concrete behavioural change.

Hard rules:
- Never invent facts, metrics, dates, names or numbers. If a stronger statement needs evidence the speaker did not give, insert a visible placeholder such as [X%], [date], [source] or [owner] so the speaker knows exactly what to bring.
- Ground everything in the slide content and transcript you are given. Quote the speaker verbatim when citing what they said.
- Speech-to-text transcripts contain recognition errors; do not penalise obvious mis-transcriptions.
- Plain, spoken English. Short sentences. No jargon the audience would not use.`;

async function structured<T extends z.ZodType>(schema: T, task: string, payload: unknown, effort: 'low' | 'medium' | 'high'): Promise<z.infer<T>> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort, format: betaZodOutputFormat(schema) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `${task}\n\n<input>\n${JSON.stringify(payload, null, 2)}\n</input>` }],
  });
  if (response.stop_reason === 'refusal') throw new Error(`AI engine declined (${response.stop_details?.category ?? 'unspecified'})`);
  if (response.stop_reason === 'max_tokens') throw new Error('AI engine response truncated');
  if (!response.parsed_output) throw new Error('AI engine returned unparseable output');
  return response.parsed_output as z.infer<T>;
}

function audienceBrief(a: ScriptRequest['audience']) {
  const p = AUDIENCES[a];
  return `Audience: ${p.label}. They reward: ${p.wants}`;
}

export function runScript(req: ScriptRequest) {
  const modeRule = {
    SYNTHESIZED: 'Write a natural spoken script for each slide.',
    EMBEDDED_NOTES: "Keep the speaker's own notes as the script where present, only tightening wording; write a script where notes are empty.",
    CUE_CARDS: 'Write each script as 2-4 short cue lines (not full prose), so the speaker ad-libs around them.',
  }[req.scriptMode];

  return structured(
    ScriptResponseSchema,
    `Prepare a rehearsal script for this deck.
${audienceBrief(req.audience)}
Primary value pillar: ${req.pillar}. Technical depth 1-5: ${req.depth}.
${modeRule}
- Size each slide's script to its allocatedSec at about 140 words per minute.
- Open slide 1 with the hook this audience cares about; close the final slide with an explicit ask.
- talkingPoints: the 2-4 facts that MUST be said on the slide, in the speaker's terms.
- hook: one coaching line on how to open the slide for this audience.
- flightChecks: up to 4 structural gaps a skeptical member of this audience would notice before the meeting (unquantified claims, missing ask, buried lead, overloaded slides). Empty if none.
Return one entry per slide, same index values as the input.`,
    req,
    'medium',
  );
}

export function runAudit(req: AuditRequest) {
  return structured(
    AuditResponseSchema,
    `Audit this rehearsal.
${audienceBrief(req.audience)}
- summary: 2-3 sentences. Lead with the single most important change for next time.
- strengths / risks: up to 4 each, specific, citing slides.
- objectiveAlignment (0-100): how well the spoken content delivered the planned talking points and objectives, judged semantically.
- persuasion (0-100): ownership and quantification of claims vs hedging and apology.
- objectives: one entry per objective; evidence is a short verbatim quote, or "" if not addressed.
- remediations: up to 8 of the weakest spoken sentences (hedges, diminishers, apologies, fillers, or a buried lead where the key point came late). "spoken" must be verbatim from the transcript. "executive" is the rewrite, using placeholders instead of invented numbers.`,
    req,
    'medium',
  );
}

export function runDefense(req: AuditRequest) {
  const personas = AUDIENCES[req.audience].personas.join(', ');
  return structured(
    DefenseResponseSchema,
    `Generate exactly 10 cross-examination questions this audience would ask after this rehearsal, hardest first.
${audienceBrief(req.audience)}
Personas to voice the questions: ${personas}.
- Target real weaknesses: unsupported or absolute claims, skipped slides, hidden dependencies, cost and timeline risk, and anything the speaker glossed over.
- target: the slide and verbatim claim under attack.
- intent: the stakeholder motivation behind the question.
- strategy: the answer structure in one line (arrows between steps).
- modelAnswer: a PREP answer (Point, Reason, Example, Point) in the speaker's voice, with placeholders for any evidence the speaker has not provided.`,
    req,
    'medium',
  );
}
