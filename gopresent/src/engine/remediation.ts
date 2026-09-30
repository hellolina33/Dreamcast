import { hasNumber, splitSentences } from './text';
import type { Remediation, RemediationCategory, SpokenSegment } from './types';

interface Rule {
  category: RemediationCategory;
  detect: RegExp;
  rationale: string;
}

const RULES: Rule[] = [
  {
    category: 'DEFENSIVE_APOLOGY',
    detect: /\b(sorry|apologi[sz]e|bear with me|excuse the|i'?m not (totally |really |entirely )?sure|this (slide )?(is|might be) (a bit )?(confusing|messy|busy)|i know this is)\b/i,
    rationale: 'Pre-emptive apology hands the room permission to discount you. Direct attention to the decision variable instead.',
  },
  {
    category: 'HEDGE_AND_UNCERTAINTY',
    detect: /\b(i (kind of |sort of )?think|i guess|i feel like|maybe|perhaps|might|probably|hopefully|kind of|sort of|i believe|could potentially|somewhat|more or less)\b/i,
    rationale: 'Speculative verbs signal you do not own the outcome. State it, then state your confidence bound if one is needed.',
  },
  {
    category: 'DIMINISHER',
    detect: /\b(just|a little bit|a bit|only a|quick(ly)? (update|thing)|small thing|not a big deal)\b/i,
    rationale: 'Diminishers shrink your own work before the room has judged it. Let the result carry its own weight.',
  },
  {
    category: 'FILLER',
    detect: /\b(um+|uh+|erm|you know|basically|literally|i mean)\b/i,
    rationale: 'Fillers cost credibility per second spoken. Replace them with a silent pause.',
  },
];

const STRIP: [RegExp, string][] = [
  [/,?\s*\b(um+|uh+|erm|er|ah)\b,?/gi, ' '],
  [/,?\s*\b(you know|i mean|basically|literally|actually)\b,?/gi, ' '],
  [/\b(sorry( about that| for this| if this is (a bit )?\w+)?|bear with me|excuse the \w+),?\s*/gi, ''],
  [/\bi'?m not (totally |really |entirely )?sure(,| but| if| whether)?\s*/gi, ''],
  [/\bi (kind of |sort of )?think (that )?/gi, ''],
  [/\bi (guess|believe|feel like) (that )?/gi, ''],
  [/\b(kind of|sort of|somewhat|more or less)\s+/gi, ''],
  [/\b(just|a little bit|a bit|really|very)\s+/gi, ''],
  [/\b(could potentially|might|may|could)\s+(see|get|achieve|deliver|reach|have)\b/gi, 'will $2'],
  [/\bwe might\b/gi, 'we will'],
  [/\b(maybe|perhaps|probably|hopefully),?\s*/gi, ''],
];

const VAGUE_GAIN = /\bsome (efficiency|cost|revenue|conversion|time) (improvements?|gains?|savings?)\b/gi;

/**
 * Deterministic executive rewrite. It removes hedges and apologies but never invents
 * numbers: if the claim is unquantified, a visible [X%] placeholder tells the speaker
 * exactly where evidence is missing.
 */
export function rewriteExecutive(spoken: string): string {
  // Apologising for your own slide: point the room at what matters instead.
  if (/\b(sorry|apologi[sz]e|bear with me)\b/i.test(spoken) && /\b(slide|chart|table|numbers|this)\b.*\b(messy|confusing|busy|dense|complicated|a lot)\b/i.test(spoken)) {
    return 'Focus on the highlighted figure: [the one number] is what drives this decision.';
  }
  let out = spoken.trim();
  for (const [re, rep] of STRIP) out = out.replace(re, rep);
  out = out.replace(VAGUE_GAIN, hasNumber(out) ? '$1 $2' : '[X%] $1 $2');
  out = out.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[,\s]+/, '').replace(/,\s*,/g, ',').replace(/[,;]\s*([.!?]?)$/, '$1').trim();
  // A sentence of pure apology collapses to nothing: redirect instead.
  if (out.split(/\s+/).length < 4) out = 'Focus on the one number on this slide that drives the decision: [state it].';
  out = out[0].toUpperCase() + out.slice(1);
  if (!/[.!?]$/.test(out)) out += '.';
  const isOutcomeClaim = /\b(improve\w*|increase\w*|reduc\w*|gain\w*|sav\w*|grow\w*|lift|impact|efficien\w*|faster|cheaper|better)\b/i.test(out);
  if (isOutcomeClaim && !hasNumber(out) && !out.includes('[')) out = out.replace(/\.$/, '') + ', by [X%] within [timeframe].';
  return out;
}

export function detectRemediations(segments: SpokenSegment[], limit = 12): Remediation[] {
  const out: Remediation[] = [];
  const seen = new Set<string>();
  for (const seg of segments) {
    for (const sentence of splitSentences(seg.text)) {
      const rule = RULES.find((r) => r.detect.test(sentence));
      if (!rule) continue;
      const key = sentence.toLowerCase();
      if (seen.has(key) || sentence.split(/\s+/).length < 4) continue;
      seen.add(key);
      out.push({
        id: `rem_${String(out.length + 1).padStart(2, '0')}`,
        slideIndex: seg.slideIndex,
        tMs: seg.tMs,
        category: rule.category,
        spoken: sentence,
        executive: rewriteExecutive(sentence),
        rationale: rule.rationale,
      });
    }
  }
  // Show the most damaging categories first.
  const order: RemediationCategory[] = ['DEFENSIVE_APOLOGY', 'HEDGE_AND_UNCERTAINTY', 'BURIED_LEAD', 'DIMINISHER', 'FILLER'];
  return out.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.tMs - b.tMs).slice(0, limit);
}

export function isHedged(sentence: string): boolean {
  return RULES.slice(0, 3).some((r) => r.detect.test(sentence));
}
