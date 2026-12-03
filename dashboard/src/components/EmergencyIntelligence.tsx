'use client';

import { useEffect, useState } from 'react';

type AreaAssessment = {
  id: string; state: string; mode: string; validUntil: string; alertId: string | null;
  result?: { sourceEvidence: {name: string; validAt: string}[]; acceptedReportsUsed: number;
    estimatedWeather?: { rain_mm: number; conflicts: string[] } | null } | null;
};
export type RouteExercise = {
  chosen: 'rl' | 'a_star' | 'none'; policyVersion: string; reason: string;
  rlRoute: { path: string[] } | null; baseline: { found: boolean; path?: string[] };
};
export type TriageRun = {
  attempt: number; state: string; engineVersion: string;
  result: { candidates: { teamId: string; etaSeconds: number }[] };
};
export type EmergencyIntelligenceData = {
  assignedRecommendation?: { mode: 'SIMULATED'; assessedAt: string; validUntil: string; etaSeconds: number; reasons: string[] } | null;
  areaAssessmentAvailable?: boolean;
  model2?: AreaAssessment | null;
  routeExerciseAvailable?: boolean;
  triage: { priority: string; engineVersion: string; factors: string[] | null; assessedAt: string | null; queueAgeSeconds?: number | null; assessmentDelayed?: boolean } | null;
  areaAlerts: { id: string; title: string; area: string; severity: string; source: string; sourceKind: string; expiresAt: string }[] | null;
  areaEvidence: {
    radiusKm: number; since: string; generatedAt: string; limited: boolean;
    counts: { category: string; verified: number; unverified: number }[];
  } | null;
};

export type IncidentWeatherData = {
  source: string;
  state: 'CURRENT' | 'STALE';
  retrievedAt: string;
  current: { temperatureC: number | null; precipitationMm: number | null; windKmh: number | null };
};

export default function EmergencyIntelligence({ load, loadWeather, assessArea, draftAlert, runRoute, loadTriageHistory }: {
  load: () => Promise<EmergencyIntelligenceData | undefined>;
  loadWeather?: () => Promise<IncidentWeatherData | undefined>;
  assessArea?: (requestKey: string) => Promise<AreaAssessment>;
  draftAlert?: (id: string) => Promise<void>;
  runRoute?: (blocked: [string, string][]) => Promise<RouteExercise>;
  loadTriageHistory?: () => Promise<TriageRun[]>;
}) {
  const [data, setData] = useState<EmergencyIntelligenceData>();
  const [failed, setFailed] = useState(false);
  const [assessment, setAssessment] = useState<AreaAssessment>();
  const [requestKey, setRequestKey] = useState<string>();
  const [exercise, setExercise] = useState<RouteExercise>();
  const [history, setHistory] = useState<TriageRun[]>();
  const [closeRoad, setCloseRoad] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Request unavailable.'); }
    finally { setBusy(false); }
  }
  const [weather, setWeather] = useState<IncidentWeatherData>();
  const [weatherState, setWeatherState] = useState<'IDLE' | 'LOADING' | 'UNAVAILABLE'>('IDLE');

  async function refreshWeather() {
    if (!loadWeather) return;
    setWeatherState('LOADING');
    try {
      const sample = await loadWeather();
      if (!sample?.current || !sample.retrievedAt) {
        setWeatherState('UNAVAILABLE');
        return;
      }
      setWeather(sample);
      setWeatherState('IDLE');
    } catch {
      setWeatherState('UNAVAILABLE');
    }
  }
  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const next = await load();
        if (active) { setData(next); setFailed(!next); }
      } catch {
        if (active) { setData(undefined); setFailed(true); }
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [load]);

  const triage = data?.triage;
  const area = data?.areaEvidence;
  const currentArea = data?.model2;
  const model2 = currentArea && (!assessment || Date.parse(currentArea.validUntil) >= Date.parse(assessment.validUntil))
    ? currentArea : assessment;
  const areaDeadline = Date.parse(model2?.validUntil ?? '');
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const remaining = areaDeadline - Date.now();
    if (!(remaining > 0) || remaining > 2_147_483_647) return;
    const timer = setTimeout(() => setClockTick(tick => tick + 1), remaining);
    return () => clearTimeout(timer);
  }, [areaDeadline, clockTick]);
  const areaCurrent = areaDeadline > Date.now();
  const routePath = exercise?.chosen === 'rl' ? exercise.rlRoute?.path
    : exercise?.chosen === 'a_star' ? exercise.baseline.path : undefined;
  return <section aria-label="Emergency intelligence">
    <h3>Advisory emergency triage</h3>
    {failed ? <p>Emergency intelligence is unavailable.</p> : !data ? <p>Loading triage…</p> :
      !triage ? <p>No triage is recorded for this incident.</p> : <>
        <p>{triage.priority} · {triage.assessedAt ? triage.engineVersion : 'Initial priority · Assessment queued'}</p>
        {triage.assessedAt && <p>Assessed {new Date(triage.assessedAt).toLocaleString()}</p>}
        {triage.assessmentDelayed && <p role="status">Assessment delayed · {triage.queueAgeSeconds} seconds queued. Initial urgency remains visible for manual review.</p>}
        {triage.factors && <ul>{triage.factors.map(factor => <li key={factor}>{factor}</li>)}</ul>}
      </>}
    {data?.assignedRecommendation && Date.parse(data.assignedRecommendation.validUntil) > Date.now() && <div>
      <h4>Advisory recommendation for your assigned team</h4>
      <p>Simulation · Estimated {data.assignedRecommendation.etaSeconds} seconds · Assessed {new Date(data.assignedRecommendation.assessedAt).toLocaleString()}</p>
      <ul>{data.assignedRecommendation.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </div>}
    {message && <p role="status">{message}</p>}
    {loadTriageHistory && triage && <div>
      <button disabled={busy} onClick={() => void run(async () => setHistory(await loadTriageHistory()))}>Read advisory history</button>
      {history && <ul>{history.map(item => <li key={item.attempt}>
        Attempt {item.attempt} · {item.engineVersion} · {item.state.replaceAll('_', ' ').toLowerCase()}
        {item.result.candidates.map(team => <p key={team.teamId}>Team {team.teamId} · estimated {team.etaSeconds} seconds at assessment time</p>)}
      </li>)}</ul>}
    </div>}
    {data?.areaAssessmentAvailable && assessArea && <div>
      <h3>Model 2 area exercise</h3>
      <button disabled={busy} onClick={() => void run(async () => {
        const key = requestKey ?? crypto.randomUUID();
        setRequestKey(key);
        const saved = await assessArea(key);
        setAssessment(saved);
        if (saved.state !== 'PROCESSING') setRequestKey(undefined);
      })}>Assess reviewed evidence</button>
      {model2 && <>
        <p>{model2.mode === 'SIMULATED' ? 'Simulation' : model2.mode === 'PROVIDER_FORECAST_PREVIEW' ? 'Provider forecast preview' : 'Sources unavailable'}
          {' · '}{model2.state.replaceAll('_', ' ').toLowerCase()}
          {areaCurrent ? ` · Until ${new Date(areaDeadline).toLocaleString()}` : ' · Assessment expired or validity unavailable'}</p>
        {areaCurrent && model2.result && <p>{model2.result.acceptedReportsUsed} admitted observations
          {model2.result.estimatedWeather && ` · Estimated precipitation ${model2.result.estimatedWeather.rain_mm} mm`}
          {model2.result.estimatedWeather?.conflicts.length ? ` · Conflicts: ${model2.result.estimatedWeather.conflicts.join(', ')}` : ''}</p>}
        {areaCurrent && model2.result?.sourceEvidence.map(source => <p key={source.name}>{source.name} · {new Date(source.validAt).toLocaleString()}</p>)}
        {draftAlert && areaCurrent && model2.state === 'EXERCISE_CANDIDATE' &&
          <button disabled={busy || !!model2.alertId} onClick={() => void run(async () => {
            await draftAlert(model2.id);
            setMessage('Draft saved. A different administrator can authorize it in Disaster alerts.');
          })}>Create simulation alert draft</button>}
      </>}
    </div>}
    {data?.routeExerciseAvailable && runRoute && <div>
      <h3>Model 4 route simulation</h3>
      <label><input type="checkbox" disabled={busy} checked={closeRoad} onChange={event => {
        setCloseRoad(event.target.checked); setExercise(undefined);
      }} /> Close both roads out of the training station</label>
      <button disabled={busy} onClick={() => void run(async () => {
        setExercise(undefined);
        setExercise(await runRoute(closeRoad ? [['station', 'market'], ['station', 'bridge']] : []));
      })}>Calculate training route</button>
      {exercise && <p>Simulation · {exercise.policyVersion} · {exercise.chosen === 'rl' ? 'RL recommendation' :
        exercise.chosen === 'a_star' ? 'A* fallback' : 'No route'} · {exercise.reason}
        {routePath && ` · ${routePath.join(' → ')}`}</p>}
    </div>}
    {loadWeather && <>
      <h3>Incident-area weather</h3>
      <button disabled={weatherState === 'LOADING'} onClick={refreshWeather}>
        {weatherState === 'LOADING' ? 'Checking weather…' : 'Check area weather'}
      </button>
      {weatherState === 'UNAVAILABLE' && <p role="status">Unable to refresh weather.</p>}
      {weather && <p>
        {weather.state === 'STALE' || weatherState === 'UNAVAILABLE' || Date.now() - Date.parse(weather.retrievedAt) > 900000 ? 'Saved weather · ' : ''}
        {weather.source} · Updated {new Date(weather.retrievedAt).toLocaleString()}
        {weather.current.temperatureC != null && ` · ${weather.current.temperatureC} °C`}
        {weather.current.precipitationMm != null && ` · ${weather.current.precipitationMm} mm precipitation`}
        {weather.current.windKmh != null && ` · Wind ${weather.current.windKmh} km/h`}
      </p>}
    </>}
    {data?.areaAlerts != null && <>
      <h3>Platform alerts for this incident area</h3>
      {data.areaAlerts.length === 0 ? <p>No active platform alerts for this location.</p> :
        <ul>{data.areaAlerts.map(alert => <li key={alert.id}>
          {alert.title} · {alert.severity} · {alert.area} · {alert.sourceKind === 'DEMO' ? 'Local exercise' : alert.source}
          {' · Expires '}{new Date(alert.expiresAt).toLocaleString()}
        </li>)}</ul>}
    </>}
    {area && <>
      <h3>Area observations</h3>
      <p>Within {area.radiusKm} km · Since {new Date(area.since).toLocaleString()}</p>
      {area.counts.length === 0 ? <p>No eligible observations in this area.</p> :
        <ul>{area.counts.map(row => <li key={row.category}>
          {row.category} · {row.verified} verified · {row.unverified} awaiting review
        </li>)}</ul>}
      {area.limited && <p>Counts cover the latest 500 candidate observations.</p>}
      {!model2 && <p>Area assessment unavailable.</p>}
    </>}
  </section>;
}
