import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Calibration } from './components/Calibration';
import { Cockpit } from './components/Cockpit';
import { Debrief } from './components/Debrief';
import { PreFlight } from './components/PreFlight';
import { buildLocalDebrief } from './engine/debrief';
import { loadHistory, saveFlight } from './engine/history';
import { transition, type Phase } from './engine/machine';
import { buildPlan } from './engine/plan';
import type { Audience, Debrief as DebriefT, FlightOverrides, FlightRecording, HistoryEntry, PracticeMode, SourceDeck } from './engine/types';
import { checkAi, enrichPlan, hydrateDebrief } from './services/api';

export type PlanStatus = 'local' | 'enriching' | 'ai' | 'failed';

const DEFAULT_OVERRIDES: FlightOverrides = { targetDurationSec: null, depth: null, scriptMode: 'SYNTHESIZED', qaBuffer: false, objectives: '' };

export default function App() {
  const [phase, dispatch] = useReducer(transition, { name: 'IDLE' } as Phase);
  const [audience, setAudience] = useState<Audience>('SLT');
  const [overrides, setOverrides] = useState<FlightOverrides>(DEFAULT_OVERRIDES);
  const [ai, setAi] = useState(false);
  const [planStatus, setPlanStatus] = useState<PlanStatus>('local');
  const [hydrating, setHydrating] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const currentPlanId = useRef<string | null>(null);
  const debriefRef = useRef<DebriefT | null>(null);

  useEffect(() => {
    void checkAi().then(setAi);
  }, []);

  const plan = useCallback(
    (deck: SourceDeck, aud: Audience, ov: FlightOverrides) => {
      const p = buildPlan(deck, aud, ov);
      currentPlanId.current = p.flightId;
      if (ai) {
        setPlanStatus('enriching');
        enrichPlan(p, deck)
          .then((rich) => {
            // Ignore late results for a plan the user has already changed.
            if (currentPlanId.current !== p.flightId) return;
            dispatch({ type: 'PLAN_UPDATED', plan: rich });
            setPlanStatus('ai');
          })
          .catch(() => currentPlanId.current === p.flightId && setPlanStatus('failed'));
      } else setPlanStatus('local');
      return p;
    },
    [ai],
  );

  const loadDeck = useCallback(
    async (load: () => Promise<SourceDeck>) => {
      dispatch({ type: 'PARSE_STARTED' });
      try {
        const deck = await load();
        if (!deck.slides.length) throw new Error('No slides found.');
        dispatch({ type: 'PLAN_READY', deck, plan: plan(deck, audience, overrides) });
      } catch (e) {
        dispatch({ type: 'PARSE_FAILED', error: e instanceof Error ? e.message : String(e) });
      }
    },
    [audience, overrides, plan],
  );

  const reconfigure = useCallback(
    (aud: Audience, ov: FlightOverrides) => {
      setAudience(aud);
      setOverrides(ov);
      if (phase.name === 'READY') dispatch({ type: 'PLAN_UPDATED', plan: plan(phase.deck, aud, ov) });
    },
    [phase, plan],
  );

  const endFlight = useCallback(
    (rec: FlightRecording, mode: PracticeMode) => {
      if (phase.name !== 'IN_FLIGHT') return;
      const p = phase.plan;
      const local = buildLocalDebrief(p, rec);
      debriefRef.current = local;
      dispatch({ type: 'FLIGHT_ENDED', recording: rec, debrief: local });
      setHistory(saveFlight(p, mode, local));
      if (ai && rec.segments.length) {
        setHydrating(true);
        void hydrateDebrief(p, rec, (patch) => {
          if (!debriefRef.current || debriefRef.current.flightId !== p.flightId) return;
          debriefRef.current = patch(debriefRef.current);
          dispatch({ type: 'DEBRIEF_UPDATED', debrief: debriefRef.current });
        }).finally(() => {
          setHydrating(false);
          if (debriefRef.current?.flightId === p.flightId) setHistory(saveFlight(p, mode, debriefRef.current));
        });
      }
    },
    [phase, ai],
  );

  switch (phase.name) {
    case 'IDLE':
    case 'PARSING':
    case 'READY':
      return (
        <PreFlight
          phase={phase}
          audience={audience}
          overrides={overrides}
          ai={ai}
          planStatus={planStatus}
          history={history}
          onLoad={loadDeck}
          onConfigure={reconfigure}
          onStart={() => dispatch({ type: 'START' })}
          onReset={() => dispatch({ type: 'RESET' })}
          onHistoryCleared={() => setHistory([])}
        />
      );
    case 'CALIBRATING':
      return <Calibration plan={phase.plan} onReady={(mode) => dispatch({ type: 'DEVICES_OK', mode })} onCancel={() => dispatch({ type: 'CANCEL' })} />;
    case 'IN_FLIGHT':
      return <Cockpit plan={phase.plan} mode={phase.mode} onEnd={endFlight} onAbort={() => dispatch({ type: 'CANCEL' })} />;
    case 'DEBRIEF':
      return (
        <Debrief
          plan={phase.plan}
          recording={phase.recording}
          debrief={phase.debrief}
          hydrating={hydrating}
          history={history}
          onRefly={() => dispatch({ type: 'REFLY' })}
          onNewDeck={() => dispatch({ type: 'RESET' })}
        />
      );
  }
}
