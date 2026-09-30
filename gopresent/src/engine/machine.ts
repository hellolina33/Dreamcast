import type { Debrief, FlightPlan, FlightRecording, PracticeMode, SourceDeck } from './types';

/**
 * Session lifecycle. Deliberately smaller than the v2 spec: pace/gaze drift are
 * ambient signals inside IN_FLIGHT, not states, and hardware failure degrades the
 * practice mode instead of bouncing the user back to setup.
 */
export type Phase =
  | { name: 'IDLE'; error?: string }
  | { name: 'PARSING' }
  | { name: 'READY'; deck: SourceDeck; plan: FlightPlan }
  | { name: 'CALIBRATING'; deck: SourceDeck; plan: FlightPlan }
  | { name: 'IN_FLIGHT'; deck: SourceDeck; plan: FlightPlan; mode: PracticeMode }
  | { name: 'DEBRIEF'; deck: SourceDeck; plan: FlightPlan; recording: FlightRecording; debrief: Debrief };

export type Event =
  | { type: 'PARSE_STARTED' }
  | { type: 'PARSE_FAILED'; error: string }
  | { type: 'PLAN_READY'; deck: SourceDeck; plan: FlightPlan }
  | { type: 'PLAN_UPDATED'; plan: FlightPlan }
  | { type: 'START' }
  | { type: 'DEVICES_OK'; mode: PracticeMode }
  | { type: 'CANCEL' }
  | { type: 'FLIGHT_ENDED'; recording: FlightRecording; debrief: Debrief }
  | { type: 'DEBRIEF_UPDATED'; debrief: Debrief }
  | { type: 'REFLY' }
  | { type: 'RESET' };

export function transition(state: Phase, ev: Event): Phase {
  switch (ev.type) {
    case 'RESET':
      return { name: 'IDLE' };
    case 'PARSE_STARTED':
      return state.name === 'IDLE' || state.name === 'READY' ? { name: 'PARSING' } : state;
    case 'PARSE_FAILED':
      return state.name === 'PARSING' ? { name: 'IDLE', error: ev.error } : state;
    case 'PLAN_READY':
      return state.name === 'PARSING' ? { name: 'READY', deck: ev.deck, plan: ev.plan } : state;
    case 'PLAN_UPDATED':
      if (state.name === 'READY' || state.name === 'CALIBRATING') return { ...state, plan: ev.plan };
      return state;
    case 'START':
      return state.name === 'READY' && state.plan.slides.length > 0 ? { name: 'CALIBRATING', deck: state.deck, plan: state.plan } : state;
    case 'DEVICES_OK':
      return state.name === 'CALIBRATING' ? { name: 'IN_FLIGHT', deck: state.deck, plan: state.plan, mode: ev.mode } : state;
    case 'CANCEL':
      return state.name === 'CALIBRATING' || state.name === 'IN_FLIGHT' ? { name: 'READY', deck: state.deck, plan: state.plan } : state;
    case 'FLIGHT_ENDED':
      return state.name === 'IN_FLIGHT'
        ? { name: 'DEBRIEF', deck: state.deck, plan: state.plan, recording: ev.recording, debrief: ev.debrief }
        : state;
    case 'DEBRIEF_UPDATED':
      return state.name === 'DEBRIEF' && state.debrief.flightId === ev.debrief.flightId ? { ...state, debrief: ev.debrief } : state;
    case 'REFLY':
      return state.name === 'DEBRIEF' ? { name: 'CALIBRATING', deck: state.deck, plan: state.plan } : state;
  }
}
