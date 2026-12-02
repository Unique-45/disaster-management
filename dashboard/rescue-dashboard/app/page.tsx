'use client';

import { useCallback, useEffect, useState } from 'react';
import EmergencyIntelligence, { type EmergencyIntelligenceData, type IncidentWeatherData } from '../../src/components/EmergencyIntelligence';
import IncidentVolunteers, { type VolunteerSummary } from '../../src/components/IncidentVolunteers';
import CommunicationInbox from '../../src/components/CommunicationInbox';
import ReliefExercises from '../../src/components/ReliefExercises';
import MissingPersonExercises from '../../src/components/MissingPersonExercises';
import AuthoritySignIn from '../../src/components/AuthoritySignIn';

type Status = 'ASSIGNED' | 'ACKNOWLEDGED' | 'EN_ROUTE' | 'ON_SCENE' | 'COMPLETED' | 'UNABLE_TO_RESPOND' | 'CANCELLED';
type TeamAvailability = 'AVAILABLE' | 'BUSY' | 'OFF_DUTY';
type Assignment = {
  id: string;
  rescueTeam: { name: string };
  status: Status;
  assignedAt: string;
  notes: string | null;
  triage?: { priority: string; assessedAt: string | null } | null;
};
type Detail = Assignment & {
  incident: {
    id: string;
    incidentType: string; severity: string; description: string; status: string;
    latitude: number | null; longitude: number | null; locationSource: string | null;
    createdAt: string; receivedAt: string;
  };
};
type TeamProfile = {
  id: string;
  name: string;
  teamType: string;
  baseLocation?: string | null;
  availability: TeamAvailability;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters?: number | null;
  locationUpdatedAt: string | null;
};
type TeamAssistance = { id: string; incidentId: string; status: string; request: { category: string; quantity: number | null } };
type GroundEvidence = { id: string; type: string; description: string; observedAt: string };
type Session = { token: string; user: { displayName: string | null; role: string } };

class ApiCallError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const nextActions: Partial<Record<Status, ReadonlyArray<{ status: Status; label: string }>>> = {
  ASSIGNED: [
    { status: 'ACKNOWLEDGED', label: 'Accept / Acknowledge assignment' },
    { status: 'UNABLE_TO_RESPOND', label: 'Reject / Unable to respond' },
  ],
  ACKNOWLEDGED: [
    { status: 'EN_ROUTE', label: 'Record en route' },
    { status: 'UNABLE_TO_RESPOND', label: 'Unable to respond' },
  ],
  EN_ROUTE: [{ status: 'ON_SCENE', label: 'Record arrival' }],
  ON_SCENE: [{ status: 'COMPLETED', label: 'Recommend resolution' }],
};

async function call<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`/backend/api/v1${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(10000) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw new ApiCallError(payload?.error?.message ?? 'The service is unavailable.', response.status);
  }
  return payload.data as T;
}

const label = (value: string) => value.replaceAll('_', ' ').toLowerCase();
const time = (value: string) => new Date(value).toLocaleString();

export default function RescuePage() {
  const [session, setSession] = useState<Session | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assistance, setAssistance] = useState<TeamAssistance[]>([]);
  const [assistanceState, setAssistanceState] = useState<'ready' | 'disabled' | 'error'>('ready');
  const [teamProfile, setTeamProfile] = useState<TeamProfile | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [sharingGps, setSharingGps] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [evidence, setEvidence] = useState<GroundEvidence[]>([]);
  const [evidenceError, setEvidenceError] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadAssignmentsAndTeam = useCallback(async (token: string, activeRef: { current: boolean }) => {
    try {
      const result = await call<{ items: Assignment[] }>('/rescue-assignments?limit=100', token);
      if (activeRef.current) {
        setAssignments(result.items);
        setDetail(current => current && result.items.some(item => item.id === current.id) ? current : null);
      }
    } catch (failure) {
      if (activeRef.current) {
        setAssignments([]);
        setDetail(null);
        setAssistance([]);
        setError((failure as Error).message);
      }
    }

    try {
      const profile = await call<TeamProfile>('/rescue-teams/me', token);
      if (activeRef.current && profile?.id) {
        setTeamProfile(profile);
      }
    } catch {
      // Optional telemetry endpoint if team profile isn't returned in test stubs
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const activeRef = { current: true };
    setBusy(true);

    void loadAssignmentsAndTeam(session.token, activeRef).finally(() => {
      if (activeRef.current) setBusy(false);
    });

    const timer = setInterval(() => {
      void loadAssignmentsAndTeam(session.token, activeRef);
    }, 10_000);

    call<{ items: TeamAssistance[] }>('/community/team-assistance', session.token)
      .then(result => {
        if (activeRef.current) {
          setAssistance(result.items ?? []);
          setAssistanceState('ready');
        }
      })
      .catch((failure: unknown) => {
        if (!activeRef.current) return;
        const status = failure instanceof ApiCallError ? failure.status : 0;
        if (status === 404 || status === 503) {
          setAssistanceState('disabled');
        } else {
          setAssistanceState('error');
        }
      });

    // Real-time SSE stream for instant assignment notifications
    const streamController = new AbortController();
    async function connectStream() {
      try {
        const res = await fetch('/backend/api/v1/realtime/stream', {
          method: 'GET',
          headers: {
            Accept: 'text/event-stream',
            Authorization: `Bearer ${session!.token}`,
          },
          signal: streamController.signal,
        });
        if (!res.ok || !res.body) return;
        if (activeRef.current) setStreamConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (activeRef.current) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          if (buffer.includes('\n\n')) {
            const chunks = buffer.split('\n\n');
            buffer = chunks.pop() ?? '';
            if (chunks.some(c => c.includes('assignment.updated') || c.includes('incident.'))) {
              void loadAssignmentsAndTeam(session!.token, activeRef);
            }
          }
        }
      } catch {
        // Fallback polling continues on stream disconnect
      } finally {
        if (activeRef.current) setStreamConnected(false);
      }
    }
    void connectStream();

    return () => {
      activeRef.current = false;
      clearInterval(timer);
      streamController.abort();
    };
  }, [session, loadAssignmentsAndTeam]);

  // Watch and publish responder team GPS location when enabled
  useEffect(() => {
    if (!session || !sharingGps) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Browser geolocation is unavailable on this device.');
      setSharingGps(false);
      return;
    }

    let cancelled = false;
    const publishPosition = (pos: GeolocationPosition) => {
      if (cancelled) return;
      const { latitude, longitude, accuracy } = pos.coords;
      if (Math.abs(latitude) < 1e-6 && Math.abs(longitude) < 1e-6) return;
      void call<TeamProfile>('/rescue-teams/me/location', session.token, {
        method: 'POST',
        body: JSON.stringify({
          latitude,
          longitude,
          ...(Number.isFinite(accuracy) ? { accuracyMeters: accuracy } : {}),
        }),
      })
        .then(updated => {
          if (!cancelled) {
            setTeamProfile(updated);
            setMessage('Live team GPS shared with Command Center.');
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to share team GPS.');
        });
    };

    const watchId = navigator.geolocation.watchPosition(
      publishPosition,
      (geoErr) => {
        if (!cancelled) {
          setError(`Location access unavailable: ${geoErr.message}`);
          setSharingGps(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [session, sharingGps]);

  const detailIncidentId = detail?.incident.id;
  const loadIntelligence = useCallback(async () => {
    if (!session || !detailIncidentId) return undefined;
    return call<EmergencyIntelligenceData>(`/emergency-intelligence/${detailIncidentId}`, session.token);
  }, [session, detailIncidentId]);

  const loadVolunteers = useCallback(async () => {
    if (!session || !detailIncidentId) return undefined;
    return call<VolunteerSummary>(`/incident-volunteers/${detailIncidentId}`, session.token);
  }, [session, detailIncidentId]);

  useEffect(() => {
    setEvidence([]);
    setEvidenceError(false);
    if (!session || !detail?.incident.id) return;
    let active = true;
    call<{ items: GroundEvidence[] }>(`/rescue-ground-reports/${detail.incident.id}`, session.token)
      .then(result => { if (active) setEvidence(result.items); })
      .catch(() => { if (active) setEvidenceError(true); });
    return () => { active = false; };
  }, [session, detail]);

  if (!session) return <AuthoritySignIn surface="Rescue Team" onSignIn={async (email, password) => {
    try {
      const result = await call<Session>('/auth/login', undefined, {
        method: 'POST', body: JSON.stringify({ email, password, surface: 'rescue' })
      });
      if (result.user.role !== 'RESPONDER') return 'This account cannot access the Rescue Team Dashboard.';
      setSession(result);
    } catch (failure) {
      return (failure as Error).message;
    }
  }} />;

  const token = session.token;

  async function refresh(id?: string) {
    const results = await call<{ items: Assignment[] }>('/rescue-assignments?limit=100', token);
    setAssignments(results.items);
    try {
      const profile = await call<TeamProfile>('/rescue-teams/me', token);
      if (profile?.id) setTeamProfile(profile);
    } catch {
      // Optional
    }
    try {
      setAssistance((await call<{ items: TeamAssistance[] }>('/community/team-assistance', token)).items);
      setAssistanceState('ready');
    } catch (failure) {
      setAssistance([]);
      const status = failure instanceof ApiCallError ? failure.status : 0;
      setAssistanceState(status === 404 || status === 503 ? 'disabled' : 'error');
    }
    setDetail(id && results.items.some(item => item.id === id)
      ? await call<Detail>(`/rescue-assignments/${id}`, token) : null);
  }

  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setError('');
    setMessage('');
    setBusy(true);
    try { await action(); } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function shareOneShotGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Browser geolocation is unavailable on this device.');
      return;
    }
    await perform(async () => {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10_000,
          maximumAge: 10_000,
        });
      });
      const updated = await call<TeamProfile>('/rescue-teams/me/location', token, {
        method: 'POST',
        body: JSON.stringify({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          ...(Number.isFinite(pos.coords.accuracy) ? { accuracyMeters: pos.coords.accuracy } : {}),
        }),
      });
      setTeamProfile(updated);
      setMessage('Team GPS location updated.');
    });
  }

  return <>
    <header className="rescue-header">
      <div><strong>ResQ-Safe 360</strong><p>Rescue Team Dashboard</p></div>
      <div className="header-actions">
        <span>{session.user.displayName ?? 'Responder'}</span>
        <button disabled={busy} onClick={() => perform(async () => {
          setSharingGps(false);
          await call('/auth/logout', token, { method: 'POST' });
          setAssignments([]); setAssistance([]); setTeamProfile(null); setDetail(null); setNotes(''); setSession(null);
        })}>Sign out</button>
      </div>
    </header>
    <main className="rescue-main">
      <div className="rescue-title">
        <div><h1>Assigned incidents</h1><p>View your team’s assignments and record field updates.</p></div>
        <button disabled={busy} onClick={() => perform(() => refresh(detail?.id))}>Refresh</button>
      </div>
      {error && <p role="alert" className="rescue-error">{error}</p>}
      {message && <p role="status" className="rescue-message">{message}</p>}

      <section className="team-telemetry-bar" aria-label="Team status and location telemetry">
        <div>
          <strong>{teamProfile?.name ?? 'Field Response Team'}</strong>
          <div style={{ fontSize: '0.88rem', color: '#42576d', marginTop: '0.2rem' }}>
            {teamProfile?.latitude != null && teamProfile?.longitude != null
              ? `Last GPS: ${teamProfile.latitude.toFixed(5)}, ${teamProfile.longitude.toFixed(5)} (${teamProfile.locationUpdatedAt ? time(teamProfile.locationUpdatedAt) : 'now'})`
              : 'Team live GPS not yet shared'}
          </div>
        </div>
        <div className="telemetry-controls">
          <span className={`telemetry-pill ${streamConnected ? 'live' : ''}`}>
            {streamConnected ? 'Live Stream Connected' : 'Auto-Polling (10s)'}
          </span>
          <label htmlFor="team-availability" style={{ fontSize: '0.88rem', fontWeight: 600 }}>Availability</label>
          <select
            id="team-availability"
            className="status-select"
            disabled={busy || !teamProfile}
            value={teamProfile?.availability ?? 'AVAILABLE'}
            onChange={(event) => {
              const nextStatus = event.target.value as TeamAvailability;
              void perform(async () => {
                const updated = await call<TeamProfile>('/rescue-teams/me/availability', token, {
                  method: 'PATCH',
                  body: JSON.stringify({ availability: nextStatus }),
                });
                setTeamProfile(updated);
                setMessage(`Team availability set to ${nextStatus.replaceAll('_', ' ')}.`);
              });
            }}
          >
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="BUSY">BUSY</option>
            <option value="OFF_DUTY">OFF DUTY</option>
          </select>
          <button type="button" disabled={busy} onClick={() => void shareOneShotGps()}>
            Send GPS Ping
          </button>
          <button type="button" disabled={busy} onClick={() => setSharingGps(s => !s)}>
            {sharingGps ? 'Stop Live GPS' : 'Start Live GPS'}
          </button>
        </div>
      </section>

      <div className="rescue-grid">
        <section className="rescue-panel" aria-label="Assignments">
          {busy && assignments.length === 0 ? <p role="status">Loading assignments…</p>
            : assignments.length === 0 ? <p>{error ? 'Assignment data unavailable.' : 'Your team has no assignments.'}</p>
            : <ul className="assignment-list">{assignments.map(item => <li key={item.id}>
              <button disabled={busy} aria-pressed={item.id === detail?.id} onClick={() => perform(async () => {
                setDetail(await call<Detail>(`/rescue-assignments/${item.id}`, token));
                setNotes('');
              })}>
                <span>{item.rescueTeam.name}</span>
                <span className="assignment-status">{label(item.status)}</span>
                {item.triage && <small>{item.triage.assessedAt ? 'Advisory urgency' : 'Initial urgency'} · {label(item.triage.priority)}</small>}
                <small>{time(item.assignedAt)}</small>
              </button>
            </li>)}</ul>}
        </section>
        <section className="rescue-panel" aria-label="Incident details">
          {!detail ? <p>Select an assignment to view the incident.</p> : <>
            <div className="detail-heading"><h2>{label(detail.incident.incidentType)}</h2><span className="assignment-status">{label(detail.status)}</span></div>
            <p className="description">{detail.incident.description}</p>
            {evidence.length > 0 && <div><h3>Verified ground evidence</h3>
              <ul>{evidence.map(item => <li key={item.id}>{label(item.type)} · {time(item.observedAt)} · {item.description}</li>)}</ul>
            </div>}
            <EmergencyIntelligence
              key={detail.incident.id}
              load={loadIntelligence}
              loadWeather={detail.incident.latitude != null && detail.incident.longitude != null
                ? () => call<IncidentWeatherData>('/weather/current', token, {
                    method: 'POST', body: JSON.stringify({ latitude: detail.incident.latitude, longitude: detail.incident.longitude })
                  })
                : undefined}
            />
            <IncidentVolunteers key={`volunteers-${detail.incident.id}`} load={loadVolunteers} />
            {evidenceError && <p>Verified ground evidence is unavailable.</p>}
            <dl>
              <div><dt>Severity</dt><dd>{label(detail.incident.severity)}</dd></div>
              <div><dt>Incident status</dt><dd>{label(detail.incident.status)}</dd></div>
              <div><dt>Reported</dt><dd>{time(detail.incident.createdAt)}</dd></div>
              <div><dt>Backend receipt</dt><dd>{time(detail.incident.receivedAt)}{Date.parse(detail.incident.receivedAt) - Date.parse(detail.incident.createdAt) > 60000 ? ' · Delayed receipt' : ''}</dd></div>
              <div><dt>Location</dt><dd>{detail.incident.latitude !== null && detail.incident.longitude !== null
                ? `${detail.incident.latitude.toFixed(5)}, ${detail.incident.longitude.toFixed(5)} · ${label(detail.incident.locationSource ?? 'unknown')}`
                : 'Location unavailable'}</dd></div>
            </dl>
            {detail.notes && <p className="description">{detail.notes}</p>}
            {nextActions[detail.status]?.length && <div className="field-actions">
              <label htmlFor="field-note">{detail.status === 'ON_SCENE' ? 'Observed field evidence and reason for recommending resolution' : 'Field note'}</label>
              <textarea id="field-note" maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} />
              <div>{nextActions[detail.status]?.map(action => <button key={action.status} disabled={busy || (action.status === 'COMPLETED' && !notes.trim())}
                onClick={() => perform(async () => {
                  await call(`/rescue-assignments/${detail.id}/status`, token, {
                    method: 'PATCH', body: JSON.stringify({ status: action.status, notes: notes.trim() || undefined })
                  });
                  setNotes('');
                  await refresh(detail.id);
                  setMessage(action.status === 'COMPLETED' ? 'Recommendation recorded for Operator review.' : 'Field update recorded.');
                })}>{action.label}</button>)}</div>
            </div>}
          </>}
        </section>
      </div>
      <div className="rescue-panel"><CommunicationInbox key={token} client={<T,>(path:string,init?:RequestInit)=>call<T>(path,token,init)} /></div>
      <section className="rescue-panel assistance-panel">
        <h2>Assistance linked to your assignments</h2>
        {assistance.length ? <ul>{assistance.map(item => <li key={item.id}>
          {label(item.request.category)} · {label(item.status)}{item.request.quantity ? ` · Quantity ${item.request.quantity}` : ''}
        </li>)}</ul> : <p>{assistanceState === 'error'
          ? 'Assistance data unavailable.'
          : assistanceState === 'disabled'
          ? 'Community assistance feed is disabled in standard operational mode.'
          : 'No assistance matches are linked to active assignments.'}</p>}
      </section>
      <details className="rescue-panel assistance-panel">
        <summary>Missing-person exercise</summary>
        <MissingPersonExercises client={<T,>(path: string, init?: RequestInit) => call<T>(path, token, init)} />
      </details>
      <details className="rescue-panel assistance-panel">
        <summary>Assigned recovery milestones</summary>
        <ReliefExercises client={<T,>(path: string, init?: RequestInit) => call<T>(path, token, init)} />
      </details>
    </main>
  </>;
}
