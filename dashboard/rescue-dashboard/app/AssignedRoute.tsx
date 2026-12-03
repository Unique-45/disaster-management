'use client';

import { useEffect, useRef, useState } from 'react';
import AssignedRouteMap, { type Coordinate, type Location, type RoadCondition } from './AssignedRouteMap';

type Fix = Location & { capturedAt: string; accuracyMeters: number };
type Path = { coordinates: Coordinate[]; distanceMeters: number; estimatedDurationSeconds: number };
type AreaAlerts = { status: 'AVAILABLE' | 'UNAVAILABLE'; items: {
  id: string; title: string; area: string; severity: string; source: string; expiresAt: string;
}[] };
type HistoryItem = {
  id: string; previousRouteId: string | null; calculatedAt: string; validUntil: string;
  evidence: { algorithm: 'A_STAR' | 'RL'; status: string; fallbackReason?: string; dataMode: string;
    provenance: { graphVersion: string; closureSnapshotId: string } };
};
type Recommendation = {
  status: 'ROUTE_FOUND' | 'NO_ROUTE_FOUND';
  routeId: string;
  revision: string;
  dataMode: 'EXERCISE' | 'APPROVED_PROVIDER';
  algorithm: 'A_STAR' | 'RL';
  fallbackReason: string | null;
  modelVersion?: string;
  policyVersion?: string | null;
  mapRoads?: Coordinate[][];
  areaAlerts?: AreaAlerts;
  origin: Fix;
  destination: Location & { source: string };
  calculatedAt: string;
  provenance: { graphSource: string; graphVersion: string; graphImportedAt: string; graphLicense: string;
    closureSource: string; closureObservedAt: string; validUntil: string };
  conditions: RoadCondition[];
  warnings: string[];
  reason?: 'OUTSIDE_ROAD_COVERAGE' | 'SAME_MATCHED_ROAD_NODE' | 'NO_FEASIBLE_ROAD_PATH';
  alternatives: Path[];
  coordinates: Coordinate[];
  distanceMeters: number;
  estimatedDurationSeconds?: number;
  snapDistanceMeters?: [number, number];
};
type LoadRoute = (input: { position: Fix; previousRevision?: string }) =>
  Promise<Recommendation | { status: 'UNCHANGED'; revision: string }>;
type ReportedEmergency = { incidentType: string; severity: string; description: string; createdAt: string };

const FIX_LIFETIME = 120_000;
const RECHECK_INTERVAL = 15_000;
const noRouteReasons = {
  OUTSIDE_ROAD_COVERAGE: 'An endpoint is outside reliable road-network coverage.',
  SAME_MATCHED_ROAD_NODE: 'Both locations match the same road node. Check the remaining approach locally.',
  NO_FEASIBLE_ROAD_PATH: 'No feasible road path connects these locations under the available constraints.'
};
const fallbackMessages: Record<string, string> = {
  RL_SIMULATION_ONLY: 'Model 4 field use is unavailable for this route.',
  POLICY_MISSING: 'Model 4 policy is unavailable.',
  POLICY_INVALID: 'Model 4 policy failed validation.',
  POLICY_DESTINATION_NOT_COVERED: 'Model 4 policy does not cover this destination.',
  POLICY_ROUTE_INVALID: 'Model 4 route did not satisfy the road constraints.',
  POLICY_HIGHER_COST: 'A* found a lower travel cost.',
  POLICY_INFERENCE_FAILED: 'Model 4 did not return a valid recommendation.',
  NO_FEASIBLE_ROAD_PATH: 'No feasible road path was found.'
};
const algorithmLabel = (algorithm: 'A_STAR' | 'RL') => algorithm === 'RL' ? 'Model 4 RL' : 'A* conventional routing';
const formatLocation = (location: Location) => `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
const formatTime = (value: string) => new Date(value).toLocaleString();

function meaningfulMovement(previous: Fix, next: Fix) {
  const radians = Math.PI / 180;
  const chord = Math.sin((next.latitude - previous.latitude) * radians / 2) ** 2 +
    Math.cos(previous.latitude * radians) * Math.cos(next.latitude * radians) *
    Math.sin((next.longitude - previous.longitude) * radians / 2) ** 2;
  const meters = 12_742_000 * Math.asin(Math.sqrt(Math.min(1, chord)));
  return meters >= Math.max(50, previous.accuracyMeters + next.accuracyMeters);
}

export default function AssignedRoute({ destination, report, reportRefreshFailed, load, loadHistory }: {
  destination?: Location; report?: ReportedEmergency; reportRefreshFailed?: boolean;
  load: LoadRoute; loadHistory?: () => Promise<{ items: HistoryItem[] }>;
}) {
  const [enabled, setEnabled] = useState(false);
  const [fix, setFix] = useState<Fix>();
  const [route, setRoute] = useState<Recommendation>();
  const [busy, setBusy] = useState(false);
  const [alternative, setAlternative] = useState(0);
  const [message, setMessage] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>();
  const [historyError, setHistoryError] = useState(false);
  const readHistory = useRef(loadHistory);
  readHistory.current = loadHistory;
  const run = useRef<(force: boolean) => void>(() => {});
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let watch: number | undefined;
    let latest: Fix | undefined;
    let submitted: Fix | undefined;
    let current: Recommendation | undefined;
    let pending = false;
    let retryAt = 0;
    let generation = 0;

    const clearRoute = () => {
      current = undefined;
      setRoute(undefined);
      setAlternative(0);
    };
    const hidePosition = (reason: string) => {
      generation++;
      latest = undefined;
      submitted = undefined;
      clearRoute();
      setFix(undefined);
      setBusy(false);
      setMessage(reason);
    };

    async function check(force: boolean) {
      if (!active || document.hidden || pending || !latest) return;
      const now = Date.now();
      if (!force && now < retryAt) return;
      if (now - Date.parse(latest.capturedAt) >= FIX_LIFETIME) {
        hidePosition('Device location expired. Waiting for a new position.');
        return;
      }
      if (current && Date.parse(current.provenance.validUntil) <= now) {
        clearRoute();
        setMessage('Road information expired. Checking for updated evidence.');
      }
      const moved = !submitted || meaningfulMovement(submitted, latest);
      const position = force || moved || !current || !submitted ||
        now - Date.parse(submitted.capturedAt) >= FIX_LIFETIME - RECHECK_INTERVAL ? latest : submitted;
      const previousRevision = !force && position === submitted ? current?.revision : undefined;
      if (!previousRevision && current) clearRoute();
      const requestGeneration = generation;
      pending = true;
      if (!previousRevision) setBusy(true);
      try {
        const result = await loadRef.current({ position, previousRevision });
        if (!active || generation !== requestGeneration) return;
        if (latest && meaningfulMovement(position, latest)) return;
        submitted = position;
        retryAt = 0;
        if (result.status !== 'UNCHANGED') {
          current = result;
          setRoute(result);
          setAlternative(0);
          setMessage('');
        }
      } catch (failure) {
        if (!active || generation !== requestGeneration) return;
        clearRoute();
        retryAt = Date.now() + RECHECK_INTERVAL;
        setMessage(failure instanceof Error ? failure.message : 'Routing is unavailable.');
      } finally {
        pending = false;
        if (active && generation === requestGeneration) setBusy(false);
        if (active && latest && (generation !== requestGeneration || meaningfulMovement(position, latest))) {
          void check(false);
        }
      }
    }
    run.current = force => { void check(force); };

    function visibility() {
      if (document.hidden) {
        if (watch !== undefined) navigator.geolocation.clearWatch(watch);
        watch = undefined;
        hidePosition('Route checking is paused while the dashboard is hidden.');
        return;
      }
      if (watch !== undefined) return;
      if (!navigator.geolocation) {
        setMessage('Device location is unavailable in this browser.');
        return;
      }
      setMessage('Waiting for a current device position.');
      watch = navigator.geolocation.watchPosition(sample => {
        if (!active || document.hidden || watch === undefined) return;
        const { latitude, longitude, accuracy } = sample.coords;
        if (![latitude, longitude, accuracy, sample.timestamp].every(Number.isFinite) ||
            Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy <= 0 || accuracy > 50 ||
            Date.now() - sample.timestamp >= FIX_LIFETIME || sample.timestamp > Date.now() + 15_000) {
          if (!latest) setMessage('Waiting for a current position with accuracy within 50 m.');
          return;
        }
        latest = { latitude, longitude, accuracyMeters: accuracy, capturedAt: new Date(sample.timestamp).toISOString() };
        setFix(latest);
        if (!submitted && pending) return;
        if (!submitted || meaningfulMovement(submitted, latest)) {
          clearRoute();
          void check(false);
        }
      }, failure => {
        if (!active || document.hidden || watch === undefined) return;
        hidePosition(failure.code === 1 ? 'Location permission was denied.' : 'Device location is temporarily unavailable.');
        if (failure.code === 1) {
          navigator.geolocation.clearWatch(watch);
          watch = undefined;
        }
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
    }

    visibility();
    document.addEventListener('visibilitychange', visibility);
    const interval = window.setInterval(() => { void check(false); }, RECHECK_INTERVAL);
    return () => {
      active = false;
      run.current = () => {};
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      document.removeEventListener('visibilitychange', visibility);
      window.clearInterval(interval);
    };
  }, [enabled]);

  useEffect(() => {
    if (!route) return;
    const expires = Math.min(Date.parse(route.provenance.validUntil), Date.parse(route.origin.capturedAt) + FIX_LIFETIME);
    const timer = window.setTimeout(() => setRoute(undefined), Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [route]);

  const routeId = route?.routeId;
  useEffect(() => {
    if (!showHistory || !readHistory.current) return;
    let active = true;
    setHistoryError(false);
    setHistory(undefined);
    void readHistory.current().then(result => {
      if (active) setHistory(result.items);
    }, () => {
      if (active) setHistoryError(true);
    });
    return () => { active = false; };
  }, [showHistory, routeId]);

  const path = alternative === 0 ? route : route?.alternatives[alternative - 1];
  return <section className="assigned-route" aria-label="Assigned rescue routing">
    <h3>Route to assigned incident</h3>
    {report && <section className="route-incident-report" aria-label="Reported emergency at destination" aria-live="polite">
      <h4>Reported emergency at destination</h4>
      <p className="route-incident-meta">Citizen report · {report.incidentType.replaceAll('_', ' ').toLowerCase()}
        {' · Reported severity: '}{report.severity.toLowerCase()}
        {' · Submitted '}<time dateTime={report.createdAt}>{formatTime(report.createdAt)}</time>
      </p>
      <p className="description">{report.description || 'The citizen did not provide a description.'}</p>
      {reportRefreshFailed && <p role="status">The report could not refresh. Showing the last available details.</p>}
    </section>}
    {!enabled && <p>Allow this dashboard to use your device location while this assignment is open.</p>}
    {enabled
      ? <>
          <button disabled={!fix || busy} onClick={() => run.current(true)}>Recalculate route</button>{' '}
          <button onClick={() => { setEnabled(false); setFix(undefined); setRoute(undefined); setAlternative(0); setBusy(false); setMessage(''); }}>Stop using location</button>
        </>
      : <button onClick={() => setEnabled(true)}>Use device location and request route</button>}
    <dl>
      <div><dt>Responder device location</dt><dd>{fix ? `${formatLocation(fix)} · ±${Math.round(fix.accuracyMeters)} m · ${formatTime(fix.capturedAt)}` : 'Location unavailable'}</dd></div>
      <div><dt>Assigned incident destination</dt><dd>{route ? formatLocation(route.destination) : destination ? formatLocation(destination) : 'Location unavailable'}</dd></div>
    </dl>
    {(busy || message) && <p role="status">{busy ? 'Checking road information…' : message}</p>}
    {enabled && !busy && !message && !route && <p role="status">No current route recommendation.</p>}
    {route && <>
      <p>{route.dataMode === 'EXERCISE' ? 'Exercise · ' : ''}{algorithmLabel(route.algorithm)}
        {route.algorithm === 'RL' && route.policyVersion ? ` · Policy ${route.policyVersion}` : ''}
      </p>
      {route.fallbackReason && <p>{fallbackMessages[route.fallbackReason] ?? 'Fallback details are unavailable.'}</p>}
      {route.status === 'NO_ROUTE_FOUND' && <p role="status">Route unavailable. {route.reason && noRouteReasons[route.reason]}</p>}
      {route.status === 'ROUTE_FOUND' && path && <>
        {route.alternatives.length > 0 && <label>Displayed route{' '}
          <select value={alternative} onChange={event => setAlternative(Number(event.target.value))}>
            <option value={0}>Recommended</option>
            {route.alternatives.map((_, index) => <option key={index} value={index + 1}>Alternative {index + 1}</option>)}
          </select>
        </label>}
        <p>{(path.distanceMeters / 1000).toFixed(2)} km · Estimated {Math.ceil(path.estimatedDurationSeconds! / 60)} min</p>
        {route.snapDistanceMeters && <p>Distances to matched road nodes: {route.snapDistanceMeters[0]} m from device · {route.snapDistanceMeters[1]} m from incident</p>}
      </>}
      <AssignedRouteMap origin={route.origin} destination={route.destination}
        coordinates={path?.coordinates ?? route.coordinates} conditions={route.conditions} mapRoads={route.mapRoads} />
      {route.status === 'ROUTE_FOUND' && <p>{route.dataMode === 'EXERCISE'
        ? 'The highlighted path uses synthetic roads for this routing exercise.'
        : 'Follow the highlighted road route toward the assigned incident marker. Check the final approach on site.'}</p>}
      <h4>Published area warnings</h4>
      {!route.areaAlerts || route.areaAlerts.status === 'UNAVAILABLE' ? <p>Published warnings could not be checked.</p>
        : route.areaAlerts.items.length ? <ul>{route.areaAlerts.items.map(alert => <li key={alert.id}>
          {alert.title} · {alert.area} · {alert.severity.toLowerCase()} · {alert.source} · Expires {formatTime(alert.expiresAt)}
        </li>)}</ul> : <p>No published warnings were found for this area. Check the reported emergency and road conditions above.</p>}
      <p>Calculated {formatTime(route.calculatedAt)} · Road data valid until {formatTime(route.provenance.validUntil)}</p>
      <p>Road network: {route.provenance.graphSource} {route.provenance.graphVersion} · {route.provenance.graphLicense} · Imported {formatTime(route.provenance.graphImportedAt)}</p>
      <p>Road conditions: {route.provenance.closureSource}, observed {formatTime(route.provenance.closureObservedAt)}</p>
      {route.conditions.length > 0 && <details><summary>Road condition evidence ({route.conditions.length})</summary>
        <ul>{route.conditions.map((condition, index) => <li key={index}>
          {condition.kind.toLowerCase().replaceAll('_', ' ')} · {condition.status.toLowerCase().replaceAll('_', ' ')} · {condition.source} · {formatTime(condition.observedAt)}
        </li>)}</ul></details>}
      {route.warnings.map(warning => <p key={warning}>{warning}</p>)}
    </>}
    {loadHistory && <details open={showHistory} onToggle={event => setShowHistory(event.currentTarget.open)}>
      <summary>Recent route history</summary>
      {showHistory && (historyError ? <p role="status">Route history unavailable.</p>
        : !history ? <p role="status">Loading route history…</p>
          : history.length ? <ol>{history.map(entry => <li key={entry.id}>
            {formatTime(entry.calculatedAt)} · {entry.evidence.dataMode === 'EXERCISE' ? 'Exercise · ' : ''}
            {algorithmLabel(entry.evidence.algorithm)} · {entry.evidence.status === 'ROUTE_FOUND' ? 'Route found' : 'Route unavailable'}
            {' · '}{entry.evidence.provenance.graphVersion} · Road snapshot {entry.evidence.provenance.closureSnapshotId}
          </li>)}</ol> : <p>No recorded recommendations for this assignment.</p>)}
    </details>}
  </section>;
}
