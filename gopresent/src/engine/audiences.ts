import type { Audience } from './types';

export interface AudienceProfile {
  id: Audience;
  label: string;
  short: string;
  /** What this room rewards, shown on the pre-flight card. */
  wants: string;
  minutesPerSlide: number;
  qaShare: number;
  personas: string[];
  /** Pre-flight coaching line (never shown mid-flight). */
  roast: string;
}

export const AUDIENCES: Record<Audience, AudienceProfile> = {
  SLT: {
    id: 'SLT',
    label: 'Senior Leadership',
    short: 'SLT',
    wants: 'Bottom line first, ROI, one clear ask. High skepticism, low patience.',
    minutesPerSlide: 1.0,
    qaShare: 0.3,
    personas: ['CEO', 'CFO', 'COO'],
    roast: 'SLT decides in the first 45 seconds. If the number and the ask are not on slide 1, you are presenting to phones.',
  },
  TECH: {
    id: 'TECH',
    label: 'Product & Tech',
    short: 'Tech',
    wants: 'Architecture, trade-offs, scalability, failure modes and edge cases.',
    minutesPerSlide: 1.5,
    qaShare: 0.2,
    personas: ['Principal Engineer', 'VP Engineering', 'Product Director'],
    roast: 'Engineers stop trusting you the moment a trade-off is hidden. Name what you gave up, before they do.',
  },
  COMMERCIAL: {
    id: 'COMMERCIAL',
    label: 'Commercial Ops',
    short: 'Commercial',
    wants: 'Market impact, partner friction, conversion velocity, rollout timeline.',
    minutesPerSlide: 1.25,
    qaShare: 0.2,
    personas: ['Head of Partnerships', 'Regional GM', 'Revenue Lead'],
    roast: 'Commercial leads translate everything into "what changes for my partners on Monday". Answer that before they ask.',
  },
  FINANCE: {
    id: 'FINANCE',
    label: 'Finance & Legal',
    short: 'Finance',
    wants: 'Risk, compliance posture, OPEX/CAPEX, payback period, contractual exposure.',
    minutesPerSlide: 1.5,
    qaShare: 0.25,
    personas: ['CFO', 'Financial Controller', 'General Counsel'],
    roast: 'Every unqualified number is a liability to this room. Source it, bound it, or drop it.',
  },
};

export const AUDIENCE_ORDER: Audience[] = ['SLT', 'TECH', 'COMMERCIAL', 'FINANCE'];
