'use client';

import React, { useCallback, useState, useEffect } from 'react';
import {
  IncidentReport,
  IncidentStatus,
  IncidentStatusHistory,
  RescueTeam,
  UserRole,
} from '../types';
import {
  StatusBadge,
  VerificationBadge,
  FreshnessBadge,
  SeverityBadge,
} from './Badges';
import EmergencyIntelligence, { type EmergencyIntelligenceData, type IncidentWeatherData, type TriageRun } from './EmergencyIntelligence';
import AssistanceOffers from './AssistanceOffers';
import IncidentVolunteers, { type VolunteerSummary } from './IncidentVolunteers';
import {
  request,
  updateIncidentStatus,
  getIncidentHistory,
  getRescueTeams,
  createRescueAssignment,
} from '../lib/api';

type ReporterUpdate = { submissionId: string; message: string; receivedAt: string };

function IncidentPhoto({ incidentId }: { incidentId: string }) {
  const [photo, setPhoto] = useState<string>();
  const [status, setStatus] = useState('');
  async function load() {
    setPhoto(undefined);
    setStatus('Loading photograph…');
    const result = await request<{ incidentId: string; jpegBase64: string }>(`/v1/emergencies/${encodeURIComponent(incidentId)}/photo`);
    const image = result.data;
    if (image?.incidentId !== incidentId || typeof image.jpegBase64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.jpegBase64)) {
      setStatus('Photograph unavailable for this account.');
      return;
    }
    setPhoto(`data:image/jpeg;base64,${image.jpegBase64}`);
    setStatus('');
  }
  return <section aria-label="Incident photograph">
    <button type="button" onClick={() => void load()} disabled={status === 'Loading photograph…'}>
      Open incident photograph
    </button>
    {status && <p role="status">{status}</p>}
    {photo && <img src={photo} alt="Citizen-submitted incident photograph" style={{ maxWidth: '100%', maxHeight: 360 }} />}
  </section>;
}

function ReporterUpdates({ incidentId }: { incidentId: string }) {
  const [items, setItems] = useState<ReporterUpdate[]>([]);
  const [status, setStatus] = useState('Loading reporter updates…');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    request<{ items: ReporterUpdate[] }>(`/v1/emergencies/${incidentId}/followups`).then(result => {
      if (!active) return;
      const updates = result.data?.items ?? [];
      setItems(updates);
      setStatus(result.error ? 'Reporter updates unavailable.' : updates.length ? '' : 'No updates recorded.');
    });
    return () => { active = false; };
  }, [incidentId, revision]);
  return (
    <section aria-label="Reporter updates">
      <h3>Reporter updates</h3>
      {status && <p role="status">{status}</p>}
      {items.map(update => <p key={update.submissionId} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        <time dateTime={update.receivedAt}>{new Date(update.receivedAt).toLocaleString()}</time> · {update.message}
      </p>)}
      <button onClick={() => { setItems([]); setStatus('Loading reporter updates…'); setRevision(value => value + 1); }}>
        Refresh reporter updates
      </button>
    </section>
  );
}

type FieldRecommendation = { id: string; status: string; completedAt: string | null; notes: string | null };

interface IncidentDetailModalProps {
  incident: IncidentReport | null;
  currentUserRole: UserRole;
  onClose: () => void;
  onStatusUpdated: () => void;
}

export default function IncidentDetailModal({
  incident,
  currentUserRole,
  onClose,
  onStatusUpdated,
}: IncidentDetailModalProps) {
  const incidentId = incident?.id;
  const loadIntelligence = useCallback(async () => incidentId
    ? (await request<EmergencyIntelligenceData>(`/v1/emergency-intelligence/${incidentId}`)).data
    : undefined, [incidentId]);
  const loadVolunteers = useCallback(async () => {
    if (!incidentId || (currentUserRole !== 'ADMIN' && currentUserRole !== 'OPERATOR')) return undefined;
    const result = await request<VolunteerSummary>(`/v1/incident-volunteers/${incidentId}`);
    return result.data;
  }, [incidentId, currentUserRole]);

  const [history, setHistory] = useState<IncidentStatusHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<IncidentStatus>(
    incident?.status || 'RECEIVED'
  );
  const [updateReason, setUpdateReason] = useState('');
  const [recommendation, setRecommendation] = useState<FieldRecommendation | null>(null);
  const [reviewLoadError, setReviewLoadError] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // Rescue teams state
  const [teams, setTeams] = useState<RescueTeam[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [assignmentNotes, setAssignmentNotes] = useState('');
  const [dispatchAssignment, setDispatchAssignment] = useState<FieldRecommendation | null>(null);
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [teamsMessage, setTeamsMessage] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  useEffect(() => {
    if (!incident) return;
    let active = true;
    setSelectedStatus(incident.status);
    setUpdateReason('');
    setRecommendation(null);
    setDispatchAssignment(null);
    setDispatchNotes('');
    setReviewLoadError(false);
    if (incident.status === 'ASSIGNED' && (currentUserRole === 'ADMIN' || currentUserRole === 'OPERATOR')) {
      request<{ items: FieldRecommendation[] }>(`/v1/incidents/${incident.id}/assignments?limit=1`).then(result => {
        if (!active) return;
        if (result.error) setStatusMessage({ text: 'Assignment details are unavailable. Refresh the incident.', isError: true });
        const latest = result.data?.items?.[0];
        setDispatchAssignment(latest?.status === 'ASSIGNED' ? latest : null);
      });
    }
    if (incident.status === 'IN_PROGRESS' && currentUserRole === 'OPERATOR') {
      request<{ items: FieldRecommendation[] }>(`/v1/incidents/${incident.id}/assignments?limit=1`).then(result => {
        if (!active) return;
        const latest = result.data?.items?.[0];
        setReviewLoadError(Boolean(result.error));
        setRecommendation(latest?.status === 'COMPLETED' && latest.completedAt ? latest : null);
      });
    }
    setStatusMessage(null);
    setHistoryLoading(true);

    getIncidentHistory(incident.id).then((res) => {
      if (!active) return;
      setHistory(res.history);
      setHistoryLoading(false);
    });

    setTeams([]);
    setTeamsMessage('');
    setSelectedTeamId('');
    setAssignmentNotes('');
    if (incident.status === 'VERIFIED' && (currentUserRole === 'ADMIN' || currentUserRole === 'OPERATOR')) {
      setTeamsMessage('Loading rescue teams…');
      getRescueTeams().then((res) => {
        if (!active) return;
        setTeams(res.teams);
        setTeamsMessage(res.error ?? (res.teams.some(team => team.status !== 'OFFLINE') ? '' : 'No active teams are available in your scope.'));
      });
    }
    return () => { active = false; };
  }, [incident, currentUserRole]);

  if (!incident) return null;

  const isAuthorized =
    currentUserRole === 'OPERATOR' ||
    currentUserRole === 'ADMIN';

  const nextStatus: Partial<Record<IncidentStatus, IncidentStatus[]>> = {
    RECEIVED: ['UNDER_REVIEW'],
    UNDER_REVIEW: incident.locationSource === 'GPS' || incident.locationSource === 'USER_PIN'
      ? ['VERIFIED', 'REJECTED', 'DUPLICATE'] : ['REJECTED', 'DUPLICATE'],

    RESOLVED: currentUserRole === 'ADMIN' ? ['UNDER_REVIEW'] : [],
  };

  const handleUpdateStatus = async () => {
    if (!incident) return;
    setIsUpdating(true);
    setStatusMessage(null);

    const res = await updateIncidentStatus(
      incident.id,
      selectedStatus,
      updateReason.trim() || undefined
    );

    setIsUpdating(false);
    if (res.success) {
      setStatusMessage({
        text: `Status successfully updated to ${selectedStatus}`,
        isError: false,
      });
      onStatusUpdated();
      // Refresh audit history
      getIncidentHistory(incident.id).then((h) => setHistory(h.history));
    } else {
      setStatusMessage({
        text: `Update rejected: ${res.error || 'Permission denied or invalid transition'}`,
        isError: true,
      });
    }
  };

  const reviewRecommendation = async (accept: boolean) => {
    if (!recommendation?.completedAt || !updateReason.trim()) return;
    setIsUpdating(true);
    const result = await request(`/v1/emergencies/${incident.id}/status`, {
      method: 'PATCH', body: JSON.stringify({
        status: accept ? 'RESOLVED' : 'IN_PROGRESS', reason: updateReason.trim(),
        recommendation: { assignmentId: recommendation.id, completedAt: recommendation.completedAt }
      })
    });
    setIsUpdating(false);
    setStatusMessage({ text: result.error || (accept ? 'Incident resolved.' : 'Recommendation returned to the team.'),
      isError: Boolean(result.error) });
    if (!result.error) { setRecommendation(null); setUpdateReason(''); onStatusUpdated(); }
  };

  const handleAssignTeam = async () => {
    if (!incident || !selectedTeamId) return;
    setIsAssigning(true);
    setStatusMessage(null);

    const res = await createRescueAssignment(
      incident.id,
      selectedTeamId,
      assignmentNotes.trim() || undefined
    );

    setIsAssigning(false);
    if (res.success) {
      setStatusMessage({
        text: `Assignment recorded. Dispatch has not been recorded.`,
        isError: false,
      });
      onStatusUpdated();
    } else {
      setStatusMessage({
        text: `Assignment rejected: ${res.error || 'Could not record the assignment.'}`,
        isError: true,
      });
    }
  };

  const handleDispatch = async () => {
    if (!dispatchAssignment || !dispatchNotes.trim() || isAssigning) return;
    setIsAssigning(true);
    setStatusMessage(null);
    const result = await request<{ id: string; status: string }>(
      `/v1/rescue-assignments/${dispatchAssignment.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'DISPATCHED', notes: dispatchNotes.trim() }),
      });
    setIsAssigning(false);
    const confirmed = result.data?.id === dispatchAssignment.id && result.data.status === 'DISPATCHED';
    setStatusMessage({
      text: confirmed ? 'Dispatch recorded. Team acknowledgement is pending.'
        : result.error ?? 'Dispatch could not be confirmed. Refresh the assignment.',
      isError: !confirmed,
    });
    if (confirmed) {
      setDispatchAssignment(null);
      setDispatchNotes('');
      onStatusUpdated();
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(11, 18, 32, 0.7)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Incident details"
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '820px',
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(11, 18, 32, 0.3)',
          border: '1px solid #CBD5E1',
          padding: '24px 28px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            borderBottom: '1px solid #E2E8F0',
            paddingBottom: '16px',
            marginBottom: '20px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '18px' }}>🚨</span>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.3px' }}>
                {incident.incidentType} Emergency
              </h2>
              <SeverityBadge severity={incident.severity} />
              <StatusBadge status={incident.status} />
              <VerificationBadge status={incident.verificationStatus} />
            </div>
            <div
              style={{
                fontSize: '12px',
                color: '#64748B',
                marginTop: '6px',
                fontFamily: 'monospace',
              }}
            >
              ID: {incident.id} | Client Sub ID:{' '}
              {incident.clientSubmissionId || 'N/A'}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#F1F5F9',
              border: 'none',
              borderRadius: '6px',
              width: '32px',
              height: '32px',
              fontSize: '16px',
              cursor: 'pointer',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>

        {/* Feedback message banner */}
        {statusMessage && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              marginBottom: '20px',
              backgroundColor: statusMessage.isError ? '#FEF2F2' : '#F0FDF4',
              color: statusMessage.isError ? '#991B1B' : '#166534',
              border: `1px solid ${statusMessage.isError ? '#FECACA' : '#BBF7D0'}`,
            }}
          >
            {statusMessage.text}
          </div>
        )}

        {incident.receivedAt && <p style={{ color: '#475569', fontSize: 14 }}>
          Reported {new Date(incident.createdAt).toLocaleString()} · Received {new Date(incident.receivedAt).toLocaleString()}
          {Date.parse(incident.receivedAt) - Date.parse(incident.createdAt) > 60000 && ' · Delayed receipt'}
        </p>}
        {incident.reportKind === 'QUICK_SOS' && <p><strong>Quick SOS</strong></p>}
        <EmergencyIntelligence
          key={incident.id}
          load={loadIntelligence}
          assessArea={currentUserRole === 'ADMIN' ? async requestKey => {
            const result = await request<NonNullable<EmergencyIntelligenceData['model2']>>(
              `/v1/emergency-intelligence/${incident.id}/area-assessments`,
              { method: 'POST', body: JSON.stringify({ requestKey }) });
            if (!result.data) throw new Error(result.error ?? 'Assessment unavailable.');
            return result.data;
          } : undefined}
          draftAlert={currentUserRole === 'ADMIN' ? async id => {
            const result = await request(`/v1/operations/disaster-alerts/area-candidates/${id}`, { method: 'POST' });
            if (!result.data) throw new Error(result.error ?? 'Unable to create a draft.');
          } : undefined}
          loadTriageHistory={currentUserRole === 'ADMIN' || currentUserRole === 'OPERATOR' ? async () => {
            const result = await request<{ items: TriageRun[] }>(`/v1/emergency-intelligence/${incident.id}/triage-history`);
            if (!result.data) throw new Error(result.error ?? 'Advisory history unavailable.');
            return result.data.items;
          } : undefined}
          loadWeather={incident.verificationStatus === 'VERIFIED' && incident.latitude != null && incident.longitude != null
            ? async () => (await request<IncidentWeatherData>('/v1/weather/current', {
                method: 'POST', body: JSON.stringify({ latitude: incident.latitude, longitude: incident.longitude })
              })).data
            : undefined}
        />
        {isAuthorized && <AssistanceOffers key={`assistance-${incident.id}`} incidentId={incident.id} />}
        {isAuthorized && <IncidentVolunteers key={`volunteers-${incident.id}`} load={loadVolunteers} />}
        {incident.reportKind === 'QUICK_SOS' && isAuthorized &&
          <ReporterUpdates key={`reporter-${incident.id}`} incidentId={incident.id} />}
          {incident.hasPhoto && <IncidentPhoto key={`photo-${incident.id}`} incidentId={incident.id} />}
        {/* Grid: Description & Coordinates */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 0.8fr',
            gap: '18px',
            marginBottom: '22px',
          }}
        >
          <div
            style={{
              background: '#F8FAFC',
              padding: '16px',
              borderRadius: '8px',
              border: '1px solid #E2E8F0',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '8px',
              }}
            >
              Description of Emergency
            </div>
            <p
              style={{
                margin: 0,
                fontSize: '13px',
                color: '#1E293B',
                lineHeight: '1.6',
                whiteSpace: 'pre-wrap',
              }}
            >
              {incident.description}
            </p>
          </div>

          <div
            style={{
              background: '#F8FAFC',
              padding: '16px',
              borderRadius: '8px',
              border: '1px solid #E2E8F0',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#475569',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '8px',
              }}
            >
              Location & Spatial Metadata
            </div>
            <div style={{ fontSize: '12px', color: '#1E293B', lineHeight: '1.8' }}>
              <div>
                <strong>Coordinates:</strong>{' '}
                {incident.latitude != null &&
                incident.longitude != null ? (
                  `${incident.latitude.toFixed(5)}, ${incident.longitude.toFixed(5)}`
                ) : (
                  <span style={{ color: '#E53E3E', fontWeight: 600 }}>
                    Location unavailable
                  </span>
                )}
              </div>
              <div>
                <strong>Location Source:</strong>{' '}
                {incident.locationSource || 'Unknown'}
              </div>
              <div>
                <strong>Captured At:</strong>{' '}
                {incident.locationCapturedAt
                  ? new Date(incident.locationCapturedAt).toLocaleString()
                  : 'Unknown'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                <strong>Data Freshness:</strong>{' '}
                <FreshnessBadge freshness={incident.freshness} />
              </div>
            </div>
          </div>
        </div>

        {/* Role-Based Authority Action Panel (§6 Page 2 / §7) */}
        <div
          style={{
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            padding: '18px',
            backgroundColor: '#F8FAFC',
            marginBottom: '20px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '13px', color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Operational Actions & Status Lifecycle
            </div>
            <span
              style={{
                fontSize: '11px',
                padding: '3px 10px',
                borderRadius: '4px',
                background: isAuthorized ? '#DCFCE7' : '#FEF2F2',
                color: isAuthorized ? '#166534' : '#991B1B',
                fontWeight: 700,
                border: `1px solid ${isAuthorized ? '#BBF7D0' : '#FECACA'}`,
              }}
            >
              Role: {currentUserRole} {isAuthorized ? '(Authorized)' : '(Read Only)'}
            </span>
          </div>

          {reviewLoadError && <p role="alert">Field recommendation unavailable. Refresh the incident to retry.</p>}
          {recommendation && <section aria-label="Resolution recommendation">
            <h4>Field recommendation</h4>
            <p>{recommendation.notes || 'Field evidence is missing. Return this recommendation for an update.'}</p>
            <label>Review reason <input value={updateReason} maxLength={1000} onChange={e => setUpdateReason(e.target.value)} /></label>
            <button disabled={isUpdating || !updateReason.trim() || !recommendation.notes?.trim()} onClick={() => reviewRecommendation(true)}>Approve resolution</button>
            <button disabled={isUpdating || !updateReason.trim()} onClick={() => reviewRecommendation(false)}>Return to team</button>
          </section>}
          {isAuthorized && incident.status === 'IN_PROGRESS' && !recommendation && !reviewLoadError && <p>Awaiting a field recommendation.</p>}
          {isAuthorized && incident.status !== 'IN_PROGRESS' ? (
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as IncidentStatus)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E1',
                  fontSize: '13px',
                  fontWeight: 600,
                  backgroundColor: 'white',
                  color: '#0F172A',
                }}
              >
                <option value={incident.status}>Choose a status</option>
                {(nextStatus[incident.status] ?? []).map(status =>
                  <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}

              </select>

              <input
                type="text"
                placeholder="Audit reason (e.g. Field verification confirmed)"
                value={updateReason}
                onChange={(e) => setUpdateReason(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '240px',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E1',
                  fontSize: '13px',
                }}
              />

              <button
                onClick={handleUpdateStatus}
                disabled={isUpdating || selectedStatus === incident.status}
                style={{
                  backgroundColor:
                    selectedStatus === incident.status ? '#CBD5E1' : '#2563EB',
                  color: 'white',
                  border: 'none',
                  padding: '9px 18px',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor:
                    selectedStatus === incident.status ? 'not-allowed' : 'pointer',
                  transition: 'background 0.2s',
                }}
              >
                {isUpdating ? 'Updating...' : 'Update Status'}
              </button>
            </div>
          ) : !isAuthorized && (
            <div style={{ fontSize: '12px', color: '#64748B', lineHeight: '1.5' }}>
              Notice: Citizens and non-operator roles cannot change operational status.
              Log in as an OPERATOR or ADMIN to perform lifecycle transitions.
            </div>
          )}
        </div>

        {isAuthorized && dispatchAssignment && (
          <section aria-label="Dispatch evidence">
            <p>Record how and when the assigned team was directed to respond.</p>
            <label>
              Dispatch evidence
              <textarea value={dispatchNotes} maxLength={2000}
                onChange={event => setDispatchNotes(event.target.value)} />
            </label>
            <button onClick={() => void handleDispatch()} disabled={isAssigning || !dispatchNotes.trim()}>
              Record dispatch
            </button>
          </section>
        )}
        {teamsMessage && <p role="status">{teamsMessage}</p>}
        {/* Priority 4: Verified incident assignment */}
        {isAuthorized && incident.status === 'VERIFIED' && teams.some(team => team.status !== 'OFFLINE') && (
          <div
            style={{
              border: '1px solid #E2E8F0',
              borderRadius: '8px',
              padding: '18px',
              backgroundColor: '#F8FAFC',
              marginBottom: '20px',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '13px', color: '#0F172A', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Assign Rescue Team
            </div>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12px',
                  fontWeight: 600,
                  flex: 1,
                  minWidth: '220px',
                  backgroundColor: 'white',
                }}
              >
                <option value="">Choose a rescue team</option>
                {teams.filter(team => team.status !== 'OFFLINE').map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.teamType} · {t.status === 'UNKNOWN' ? 'Readiness unknown' : t.status})
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Assignment notes / instructions"
                value={assignmentNotes}
                onChange={(e) => setAssignmentNotes(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '220px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12px',
                }}
              />
              <button
                onClick={handleAssignTeam}
                disabled={isAssigning || !selectedTeamId}
                style={{
                  backgroundColor: '#2563EB',
                  color: 'white',
                  border: 'none',
                  padding: '8px 18px',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: isAssigning ? 'not-allowed' : 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {isAssigning ? 'Assigning…' : 'Assign Rescue Team'}
              </button>
            </div>
          </div>
        )}

        {/* Priority 6: Audit History Timeline */}
        <div>
          <div
            style={{
              fontSize: '13px',
              fontWeight: 700,
              color: '#0F172A',
              marginBottom: '12px',
              textTransform: 'uppercase',
              letterSpacing: '0.4px',
            }}
          >
            Status History & Audit Trail (Priority 6)
          </div>
          {historyLoading ? (
            <div style={{ fontSize: '12px', color: '#64748B' }}>Loading audit trail...</div>
          ) : history.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#64748B' }}>
              No status changes recorded yet for this incident.
            </div>
          ) : (
            <div style={{ borderLeft: '2px solid #CBD5E1', paddingLeft: '14px', marginLeft: '6px' }}>
              {history.map((h) => (
                <div key={h.id} style={{ marginBottom: '14px', position: 'relative' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: '-19px',
                      top: '4px',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#2563EB',
                      border: '2px solid white',
                    }}
                  />
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>
                    {h.previousStatus ? `${h.previousStatus} ➔ ` : 'Initial: '}
                    {h.newStatus}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                    By: {h.changedByUser?.displayName || 'System'} (
                    {h.changedByUser?.role || 'SYSTEM'}) •{' '}
                    {new Date(h.createdAt).toLocaleString()}
                  </div>
                  {h.reason && (
                    <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px', fontStyle: 'italic' }}>
                      Reason: {h.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export { IncidentDetailModal };
