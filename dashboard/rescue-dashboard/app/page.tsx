'use client';

import { useCallback, useEffect, useState } from 'react';
import EmergencyIntelligence, { type EmergencyIntelligenceData, type IncidentWeatherData } from '../../src/components/EmergencyIntelligence';
import IncidentVolunteers, { type VolunteerSummary } from '../../src/components/IncidentVolunteers';
import CommunicationInbox from '../../src/components/CommunicationInbox';
import ReliefExercises from '../../src/components/ReliefExercises';
import PrivateCaseDesk from '../../src/components/PrivateCaseDesk';
import MissingPersonExercises from '../../src/components/MissingPersonExercises';
import AuthoritySignIn from '../../src/components/AuthoritySignIn';
import AssignedRoute from './AssignedRoute';

type Status = 'UNASSIGNED' | 'ASSIGNED' | 'DISPATCHED' | 'ACKNOWLEDGED' | 'EN_ROUTE' | 'ON_SCENE' | 'COMPLETED' | 'UNABLE_TO_RESPOND' | 'CANCELLED';
type Assignment = {
  id: string;
  rescueTeam: { name: string; teamType?: string };
  incidentType?: string;
  severity?: string;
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
type TeamAssistance = { id: string; incidentId: string; status: string; request: { category: string; quantity: number | null } };
type GroundEvidence = { id: string; type: string; description: string; observedAt: string };
type Session = { token: string; user: { displayName: string | null; role: string } };

const nextActions: Partial<Record<Status, ReadonlyArray<{ status: Status; label: string }>>> = {
  ASSIGNED: [{ status: 'UNABLE_TO_RESPOND', label: 'Unable to respond' }],
  DISPATCHED: [{ status: 'ACKNOWLEDGED', label: 'Acknowledge assignment' }, { status: 'UNABLE_TO_RESPOND', label: 'Unable to respond' }],
  ACKNOWLEDGED: [{ status: 'EN_ROUTE', label: 'Record en route' }, { status: 'UNABLE_TO_RESPOND', label: 'Unable to respond' }],
  EN_ROUTE: [{ status: 'ON_SCENE', label: 'Record arrival' }],
  ON_SCENE: [{ status: 'COMPLETED', label: 'Recommend resolution' }]
};

const workflow: Record<Status, { title: string; hint: string; tone: string }> = {
  UNASSIGNED: { title: 'Unassigned', hint: 'Dispatch will assign a team.', tone: 'neutral' },
  ASSIGNED: { title: 'Awaiting dispatch', hint: 'Dispatch must release this assignment before your team can acknowledge it.', tone: 'neutral' },
  DISPATCHED: { title: 'Needs acknowledgement', hint: 'Acknowledge when your team has received the dispatch and can respond.', tone: 'attention' },
  ACKNOWLEDGED: { title: 'Acknowledged', hint: 'Record en route once your team has started travelling to the incident.', tone: 'progress' },
  EN_ROUTE: { title: 'En route', hint: 'Record arrival once your team reaches the incident.', tone: 'progress' },
  ON_SCENE: { title: 'On scene', hint: 'When field work is complete, record your observations and recommend resolution for Operator review.', tone: 'active' },
  COMPLETED: { title: 'Recommendation submitted', hint: 'An Operator reviews the recommendation and decides whether to resolve the incident.', tone: 'active' },
  UNABLE_TO_RESPOND: { title: 'Unable to respond', hint: 'Dispatch can review your update and coordinate another response.', tone: 'neutral' },
  CANCELLED: { title: 'Cancelled', hint: 'Dispatch cancelled this assignment.', tone: 'neutral' },
};

const responseStages: ReadonlyArray<{ status: Status; title: string }> = [
  { status: 'ASSIGNED', title: 'Assigned' }, { status: 'DISPATCHED', title: 'Dispatched' },
  { status: 'ACKNOWLEDGED', title: 'Acknowledged' }, { status: 'EN_ROUTE', title: 'En route' },
  { status: 'ON_SCENE', title: 'On scene' }, { status: 'COMPLETED', title: 'Review' },
];

async function call<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`/backend/api/v1${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(10000) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    throw Object.assign(new Error(payload?.error?.message ?? 'The service is unavailable.'), { status: response.status });
  }
  return payload.data as T;
}

const label = (value: string) => value.replaceAll('_', ' ').toLowerCase();
const time = (value: string) => new Date(value).toLocaleString();
const incidentTitle = (value?: string) => value && value !== 'OTHER'
  ? `${label(value).replace(/^./, first => first.toUpperCase())} incident` : 'Emergency incident';

export default function RescuePage() {
  const [session, setSession] = useState<Session | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assistance, setAssistance] = useState<TeamAssistance[]>([]);
  const [assistanceError, setAssistanceError] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reportRefreshFailed, setReportRefreshFailed] = useState(false);
  const [evidence, setEvidence] = useState<GroundEvidence[]>([]);
  const [evidenceError, setEvidenceError] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date>();
  const [message, setMessage] = useState('');
  const [noticeCase, setNoticeCase] = useState<string>();

  useEffect(() => {
    if (!session) return;
    let active = true;
    setBusy(true);
    async function readAssignments() {
      try {
        const result = await call<{ items: Assignment[] }>('/rescue-assignments?limit=100', session!.token);
        if (active) {
          setAssignments(result.items);
          setLastSyncedAt(new Date());
          setSyncError('');
          setDetail(current => {
            if (!current) return null;
            const latest = result.items.find(item => item.id === current.id);
            return latest && latest.status !== current.status ? { ...current, ...latest }
              : latest ? current : null;
          });
        }
      } catch (failure) {
        if (active) {
          setAssignments([]);
          setDetail(null);
          setSyncError((failure as Error).message);
        }
      }
    }
    void readAssignments().finally(() => { if (active) setBusy(false); });
    const timer = setInterval(readAssignments, 10_000);
    call<{ items: TeamAssistance[] }>('/community/team-assistance', session.token)
      .then(result => { if (active) setAssistance(result.items); })
      .catch(() => { if (active) setAssistanceError(true); });
    return () => { active = false; clearInterval(timer); };
  }, [session]);

  const selectedAssignmentId = detail?.id;
  useEffect(() => {
    if (!session || !selectedAssignmentId || busy) return;
    const token = session.token;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refreshSelected() {
      try {
        const latest = await call<Detail>(`/rescue-assignments/${selectedAssignmentId}`, token);
        if (active) {
          setDetail(current => current?.id === latest.id ? latest : current);
          setReportRefreshFailed(false);
        }
      } catch (failure) {
        if (active && failure instanceof Error && 'status' in failure &&
            (failure.status === 401 || failure.status === 403 || failure.status === 404)) {
          setDetail(current => current?.id === selectedAssignmentId ? null : current);
        } else if (active) {
          setReportRefreshFailed(true);
        }
      } finally {
        if (active) timer = setTimeout(refreshSelected, 10_000);
      }
    }
    timer = setTimeout(refreshSelected, 10_000);
    return () => { active = false; clearTimeout(timer); };
  }, [busy, selectedAssignmentId, session]);

  const detailIncidentId = detail?.incident.id;
  const detailStatus = detail?.status;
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
    if (!session || !detailIncidentId) return;
    let active = true;
    call<{ items: GroundEvidence[] }>(`/rescue-ground-reports/${detailIncidentId}`, session.token)
      .then(result => { if (active) setEvidence(result.items); })
      .catch(() => { if (active) setEvidenceError(true); });
    return () => { active = false; };
  }, [session, detailIncidentId, detailStatus]);

  if (!session) return <AuthoritySignIn surface="Rescue Team" onSignIn={async (email, password, code) => {
    try {
      const result = await call<Session>('/auth/login', undefined, {
        method: 'POST', body: JSON.stringify({ email, password, surface: 'rescue', code })
      });
      if (result.user.role !== 'RESPONDER') return 'This account cannot access the Rescue Team Dashboard.';
      setSession(result);
    } catch (failure) {
      return (failure as Error).message;
    }
  }} />;

  const token = session.token;

  async function refresh(id?: string) {
    const results = await call<{ items: Assignment[] }>('/rescue-assignments?limit=100', token).catch(failure => {
      setAssignments([]);
      setDetail(null);
      setSyncError((failure as Error).message);
      throw failure;
    });
    setAssignments(results.items);
    setLastSyncedAt(new Date());
    setSyncError('');
    try {
      setAssistance((await call<{ items: TeamAssistance[] }>('/community/team-assistance', token)).items);
      setAssistanceError(false);
    } catch { setAssistance([]); setAssistanceError(true); }
    setDetail(id && results.items.some(item => item.id === id)
      ? await call<Detail>(`/rescue-assignments/${id}`, token) : null);
    setReportRefreshFailed(false);
  }

  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setError('');
    setMessage('');
    setBusy(true);
    try { await action(); } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  const team = assignments[0]?.rescueTeam;
  const selectedWorkflow = detail && workflow[detail.status];
  const stageIndex = responseStages.findIndex(stage => stage.status === detail?.status);
  const counts = [
    { label: 'Team assignments shown', count: assignments.length },
    { label: 'Needs acknowledgement', count: assignments.filter(item => item.status === 'DISPATCHED').length },
    { label: 'En route or on scene', count: assignments.filter(item => item.status === 'EN_ROUTE' || item.status === 'ON_SCENE').length },
  ];

  async function selectAssignment(id: string, jumpToCase = false) {
    setDetail(await call<Detail>(`/rescue-assignments/${id}`, token));
    setReportRefreshFailed(false);
    setNotes('');
    if (jumpToCase || window.matchMedia?.('(max-width: 880px)').matches) {
      document.getElementById('incident-details')?.scrollIntoView?.();
    }
  }

  return <>
    <header className="rescue-header">
      <div className="rescue-brand"><span className="brand-mark" aria-hidden="true">R</span>
        <div><strong>ResQ-Safe 360</strong><p>Rescue Team Dashboard</p></div>
      </div>
      <div className="header-actions">
        <span>{session.user.displayName ?? 'Responder'}</span>
        <button disabled={busy} onClick={() => perform(async () => {
          await call('/auth/logout', token, { method: 'POST' });
          setAssignments([]); setAssistance([]); setDetail(null); setNoticeCase(undefined); setNotes('');
          setLastSyncedAt(undefined); setSyncError(''); setSession(null);
        })}>Sign out</button>
      </div>
    </header>
    <nav className="workspace-nav" aria-label="Dashboard sections">
      <a href="#assignments">Assignments</a><a href="#inbox">Inbox</a><a href="#support">Case support</a>
    </nav>
    <main className="rescue-main">
      <section className="rescue-title" id="assignments">
        <div><h1>Assigned incidents</h1>
          <p>{team ? <>{team.name}{team.teamType && <> <span aria-hidden="true">·</span> <span className="team-type">{label(team.teamType)}</span></>}</>
            : 'Review dispatches and send field updates for your team.'}</p>
        </div>
        <div className="sync-controls">
          <span className="sync-label" data-state={syncError ? 'error' : lastSyncedAt ? 'ready' : 'waiting'}>
            {syncError ? 'Sync interrupted' : lastSyncedAt ? `Updated ${lastSyncedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Connecting'}
          </span>
          <button disabled={busy} onClick={() => perform(() => refresh(detail?.id))}>Refresh</button>
        </div>
      </section>
      <dl className="shift-summary" aria-label="Assignment summary">
        {counts.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{lastSyncedAt && !syncError ? item.count : '—'}</dd></div>)}
      </dl>
      {syncError && <p role="alert" className="rescue-error">Assignments could not sync. {syncError} Use Refresh to try again.</p>}
      {error && <p role="alert" className="rescue-error">{error}</p>}
      {message && <p role="status" className="rescue-message">{message}</p>}
      <div className="rescue-grid">
        <section className="rescue-panel assignment-panel" aria-labelledby="queue-title">
          <h2 id="queue-title">Team queue</h2>
          {busy && assignments.length === 0 ? <p role="status">Loading assignments…</p>
            : assignments.length === 0 ? <div className="queue-empty"><strong>{syncError ? 'Assignment data unavailable.' : 'Your team has no assignments.'}</strong>
              {!syncError && <p>New assignments will appear here after Dispatch assigns your team.</p>}
            </div>
            : <ul className="assignment-list">{assignments.map(item => <li key={item.id}>
              <button disabled={busy} aria-pressed={item.id === detail?.id} onClick={() => perform(() => selectAssignment(item.id))}>
                <strong>{incidentTitle(item.incidentType)}</strong>
                <span className="assignment-team">{item.rescueTeam.name}</span>
                <span className="assignment-status" data-tone={workflow[item.status].tone}>{workflow[item.status].title}</span>
                {item.triage && <small className="queue-urgency" data-priority={item.triage.priority}>
                  {item.triage.assessedAt ? 'Advisory urgency' : 'Initial urgency'} · {label(item.triage.priority)}
                </small>}
                {!item.triage && item.severity && <small>Reported severity · {label(item.severity)}</small>}
                <small>Assigned {time(item.assignedAt)}</small>
              </button>
            </li>)}</ul>}
        </section>
        <section id="incident-details" className="rescue-panel incident-panel" aria-label="Incident details">
          {!detail || !selectedWorkflow ? <div className="incident-empty">
            <div className="empty-mark" aria-hidden="true"><span /><span /><span /></div>
            <h2>Select an assignment</h2><p>Open a case from the team queue to see its location, response progress, and next action.</p>
          </div> : <>
            <div className="detail-heading">
              <div><p className="detail-team">{detail.rescueTeam.name}</p><h2>{incidentTitle(detail.incident.incidentType)}</h2></div>
              <span className="assignment-status" data-tone={selectedWorkflow.tone}>{selectedWorkflow.title}</span>
            </div>
            {stageIndex >= 0 && <ol className="response-stages" aria-label="Response progress">
              {responseStages.map((stage, index) => <li key={stage.status}
                aria-current={index === stageIndex ? 'step' : undefined} data-complete={index < stageIndex}>
                <span className="stage-marker" aria-hidden="true">{index < stageIndex ? '✓' : index + 1}</span><span>{stage.title}</span>
              </li>)}
            </ol>}
            <p className="description">{detail.incident.description}</p>
            <dl className="incident-facts">
              <div className="incident-location"><dt>Incident location</dt><dd>{detail.incident.latitude !== null && detail.incident.longitude !== null
                ? `${detail.incident.latitude.toFixed(5)}, ${detail.incident.longitude.toFixed(5)} · ${detail.incident.locationSource === 'GPS' ? 'GPS' : label(detail.incident.locationSource ?? 'unknown')}`
                : 'Location unavailable'}</dd></div>
              <div><dt>Severity</dt><dd>{label(detail.incident.severity)}</dd></div>
              <div><dt>Incident status</dt><dd>{label(detail.incident.status)}</dd></div>
            </dl>
            <section className="field-actions" aria-labelledby="response-action">
              <h3 id="response-action">Next action</h3><p>{selectedWorkflow.hint}</p>
              {nextActions[detail.status]?.length && <>
              <label htmlFor="field-note">{detail.status === 'ON_SCENE' ? 'Observed field evidence and reason for recommending resolution' : 'Field note'}</label>
              <textarea id="field-note" maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} />
              <div>{nextActions[detail.status]?.map(action => <button key={action.status} data-secondary={action.status === 'UNABLE_TO_RESPOND' || undefined}
                disabled={busy || (action.status === 'COMPLETED' && !notes.trim())}
                onClick={() => perform(async () => {
                  await call(`/rescue-assignments/${detail.id}/status`, token, {
                    method: 'PATCH', body: JSON.stringify({ status: action.status, notes: notes.trim() || undefined })
                  });
                  setNotes('');
                  await refresh(detail.id);
                  setMessage(action.status === 'COMPLETED' ? 'Recommendation recorded for Operator review.' : 'Field update recorded.');
                })}>{action.label}</button>)}</div>
              </>}
            </section>
            <dl className="incident-times">
              <div><dt>Reported</dt><dd>{time(detail.incident.createdAt)}</dd></div>
              <div><dt>Backend receipt</dt><dd>{time(detail.incident.receivedAt)}{Date.parse(detail.incident.receivedAt) - Date.parse(detail.incident.createdAt) > 60000 ? ' · Delayed receipt' : ''}</dd></div>
            </dl>
            {detail.notes && <div className="assignment-note"><strong>Assignment note</strong><p className="description">{detail.notes}</p></div>}
            {nextActions[detail.status] && <AssignedRoute
              key={detail.id}
              report={detail.incident}
              reportRefreshFailed={reportRefreshFailed}
              destination={detail.incident.latitude != null && detail.incident.longitude != null
                ? { latitude: detail.incident.latitude, longitude: detail.incident.longitude } : undefined}
              loadHistory={() => call(`/rescue-assignments/${detail.id}/route/history`, token)}
              load={input => call(`/rescue-assignments/${detail.id}/route`, token, {
                method: 'POST', body: JSON.stringify(input)
              })}
            />}
            <details className="incident-intelligence" key={detail.incident.id}>
              <summary>Weather, alerts and ground evidence</summary>
              {evidence.length > 0 && <div><h3>Verified ground evidence</h3>
                <ul>{evidence.map(item => <li key={item.id}>{label(item.type)} · {time(item.observedAt)} · {item.description}</li>)}</ul>
              </div>}
              {evidenceError && <p>Verified ground evidence is unavailable.</p>}
              <EmergencyIntelligence
                load={loadIntelligence}
                loadWeather={detail.incident.latitude != null && detail.incident.longitude != null
                  ? () => call<IncidentWeatherData>('/weather/current', token, {
                      method: 'POST', body: JSON.stringify({ latitude: detail.incident.latitude, longitude: detail.incident.longitude })
                    })
                  : undefined}
              />
            </details>
            <IncidentVolunteers key={`volunteers-${detail.incident.id}`} load={loadVolunteers} />
          </>}
        </section>
      </div>
      <div className="rescue-panel workspace-section" id="inbox"><CommunicationInbox key={token} client={<T,>(path:string,init?:RequestInit)=>call<T>(path,token,init)} onOpen={async target => {
        if (target.kind === 'CASE') {
          setNoticeCase(target.id);
          document.getElementById('support')?.scrollIntoView?.();
        }
        else if (target.kind === 'ASSIGNMENT') {
          await selectAssignment(target.id, true);
        } else throw new Error('Unsupported destination.');
      }} /></div>
      <div className="rescue-panel workspace-section" id="support"><PrivateCaseDesk key={token} responder initialCaseId={noticeCase} client={<T,>(path: string, options?: RequestInit) => call<T>(path, token, options)} /></div>
      <section className="rescue-panel workspace-section">
        <h2>Assistance linked to your assignments</h2>
        {assistance.length ? <ul>{assistance.map(item => <li key={item.id}>
          {label(item.request.category)} · {label(item.status)}{item.request.quantity ? ` · Quantity ${item.request.quantity}` : ''}
        </li>)}</ul> : <p>{assistanceError ? 'Assistance data unavailable.' : 'No assistance matches are linked to active assignments.'}</p>}
      </section>
      <details className="rescue-panel workspace-section">
        <summary>Missing-person exercise</summary>
        <MissingPersonExercises client={<T,>(path: string, init?: RequestInit) => call<T>(path, token, init)} />
      </details>
      <details className="rescue-panel workspace-section">
        <summary>Assigned recovery milestones</summary>
        <ReliefExercises client={<T,>(path: string, init?: RequestInit) => call<T>(path, token, init)} />
      </details>
    </main>
  </>;
}
