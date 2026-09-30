import { z } from 'zod';

/**
 * Shared contract between the browser and the optional AI engine.
 * The browser only ever sends extracted slide text and the transcript,
 * never the source file, audio or video.
 */

export const AudienceSchema = z.enum(['SLT', 'TECH', 'COMMERCIAL', 'FINANCE']);

export const ScriptRequestSchema = z.object({
  deckTitle: z.string(),
  audience: AudienceSchema,
  pillar: z.string(),
  depth: z.number(),
  scriptMode: z.enum(['SYNTHESIZED', 'EMBEDDED_NOTES', 'CUE_CARDS']),
  slides: z.array(
    z.object({ index: z.number(), title: z.string(), bullets: z.array(z.string()), notes: z.string(), allocatedSec: z.number() }),
  ),
});
export type ScriptRequest = z.infer<typeof ScriptRequestSchema>;

export const ScriptResponseSchema = z.object({
  slides: z.array(
    z.object({
      index: z.number(),
      script: z.string(),
      talkingPoints: z.array(z.string()),
      hook: z.string(),
    }),
  ),
  flightChecks: z.array(z.string()),
});
export type ScriptResponse = z.infer<typeof ScriptResponseSchema>;

export const AuditRequestSchema = z.object({
  audience: AudienceSchema,
  objectives: z.array(z.string()),
  slides: z.array(z.object({ index: z.number(), headline: z.string(), talkingPoints: z.array(z.string()), spoken: z.string() })),
  metrics: z.object({ avgWpm: z.number(), fillerCount: z.number(), totalSec: z.number(), targetSec: z.number() }),
});
export type AuditRequest = z.infer<typeof AuditRequestSchema>;

export const AuditResponseSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  risks: z.array(z.string()),
  objectiveAlignment: z.number(),
  persuasion: z.number(),
  objectives: z.array(z.object({ objective: z.string(), status: z.enum(['MET', 'PARTIAL', 'NOT_MET']), evidence: z.string() })),
  remediations: z.array(
    z.object({
      slideIndex: z.number(),
      category: z.enum(['HEDGE_AND_UNCERTAINTY', 'DIMINISHER', 'DEFENSIVE_APOLOGY', 'FILLER', 'BURIED_LEAD']),
      spoken: z.string(),
      executive: z.string(),
      rationale: z.string(),
    }),
  ),
});
export type AuditResponse = z.infer<typeof AuditResponseSchema>;

export const DefenseResponseSchema = z.object({
  questions: z.array(
    z.object({
      persona: z.string(),
      topic: z.string(),
      risk: z.enum(['HIGH', 'MEDIUM', 'LOW']),
      question: z.string(),
      target: z.string(),
      intent: z.string(),
      strategy: z.string(),
      modelAnswer: z.string(),
    }),
  ),
});
export type DefenseResponse = z.infer<typeof DefenseResponseSchema>;
