'use client';

import React, { useState, useEffect } from 'react';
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
import {
  updateIncidentStatus,
  getIncidentHistory,
  getRescueTeams,
  createRescueAssignment,
} from '../lib/api';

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
  const [history, setHistory] = useState<IncidentStatusHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<IncidentStatus>(
    incident?.status || 'RECEIVED'
  );
  const [updateReason, setUpdateReason] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // Rescue teams state
  const [teams, setTeams] = useState<RescueTeam[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [assignmentNotes, setAssignmentNotes] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  useEffect(() => {
    if (!incident) return;
    setSelectedStatus(incident.status);
    setStatusMessage(null);
    setHistoryLoading(true);

    getIncidentHistory(incident.id).then((res) => {
      setHistory(res.history);
      setHistoryLoading(false);
    });

    getRescueTeams().then((res) => {
      setTeams(res.teams);
      if (res.teams.length > 0) setSelectedTeamId(res.teams[0].id);
    });
  }, [incident]);

  if (!incident) return null;

  const isAuthorized =
    currentUserRole === 'OPERATOR' ||
    currentUserRole === 'DISPATCHER' ||
    currentUserRole === 'ADMIN';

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
        text: `Rescue team dispatched successfully!`,
        isError: false,
      });
      onStatusUpdated();
    } else {
      setStatusMessage({
        text: `Assignment failed: ${res.error || 'Server error'}`,
        isError: true,
      });
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'white',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '750px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
          padding: '24px',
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
            marginBottom: '16px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#1A202C' }}>
                {incident.incidentType} Emergency
              </h2>
              <SeverityBadge severity={incident.severity} />
              <StatusBadge status={incident.status} />
              <VerificationBadge status={incident.verificationStatus} />
            </div>
            <div
              style={{
                fontSize: '12px',
                color: '#718096',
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
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              color: '#A0AEC0',
            }}
          >
            ✕
          </button>
        </div>

        {/* Feedback message banner */}
        {statusMessage && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 500,
              marginBottom: '16px',
              backgroundColor: statusMessage.isError ? '#FFF5F5' : '#F0FFF4',
              color: statusMessage.isError ? '#C53030' : '#22543D',
              border: `1px solid ${
                statusMessage.isError ? '#FEB2B2' : '#9AE6B4'
              }`,
            }}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Grid: Description & Coordinates */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '16px',
            marginBottom: '20px',
          }}
        >
          <div
            style={{
              background: '#F7FAFC',
              padding: '14px',
              borderRadius: '8px',
              border: '1px solid #EDF2F7',
            }}
          >
            <div
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#4A5568',
                marginBottom: '6px',
              }}
            >
              Description of Emergency
            </div>
            <p
              style={{
                margin: 0,
                fontSize: '13px',
                color: '#2D3748',
                lineHeight: '1.5',
                whiteSpace: 'pre-wrap',
              }}
            >
              {incident.description}
            </p>
          </div>

          <div
            style={{
              background: '#F7FAFC',
              padding: '14px',
              borderRadius: '8px',
              border: '1px solid #EDF2F7',
            }}
          >
            <div
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: '#4A5568',
                marginBottom: '6px',
              }}
            >
              Location & Spatial Metadata
            </div>
            <div style={{ fontSize: '12px', color: '#2D3748', lineHeight: '1.6' }}>
              <div>
                <strong>Coordinates:</strong>{' '}
                {incident.latitude != null &&
                incident.longitude != null &&
                !(incident.latitude === 0 && incident.longitude === 0) ? (
                  `${incident.latitude.toFixed(5)}, ${incident.longitude.toFixed(5)}`
                ) : (
                  <span style={{ color: '#E53E3E', fontWeight: 600 }}>
                    ⚠️ Unmapped Coordinates (missing or lat 0, lng 0)
                  </span>
                )}
              </div>
              <div>
                <strong>Location Source:</strong>{' '}
                {incident.locationSource || 'GPS'}
              </div>
              <div>
                <strong>Captured At:</strong>{' '}
                {incident.locationCapturedAt
                  ? new Date(incident.locationCapturedAt).toLocaleString()
                  : 'Unknown'}
              </div>
              <div>
                <strong>Data Freshness:</strong>{' '}
                <FreshnessBadge freshness={incident.freshness} />
              </div>
            </div>
          </div>
        </div>

        {/* Role-Based Authority Action Panel (§6 Page 2 / §7) */}
        <div
          style={{
            border: '1px solid #CBD5E0',
            borderRadius: '8px',
            padding: '16px',
            backgroundColor: '#EDF2F7',
            marginBottom: '20px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '14px', color: '#2D3748' }}>
              Operational Actions & Status Lifecycle
            </div>
            <span
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                borderRadius: '4px',
                background: isAuthorized ? '#C6F6D5' : '#FED7D7',
                color: isAuthorized ? '#22543D' : '#9B2C2C',
                fontWeight: 600,
              }}
            >
              Role: {currentUserRole} {isAuthorized ? '(Authorized)' : '(Read Only)'}
            </span>
          </div>

          {isAuthorized ? (
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as IncidentStatus)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E0',
                  fontSize: '13px',
                  fontWeight: 500,
                  backgroundColor: 'white',
                }}
              >
                <option value="RECEIVED">RECEIVED</option>
                <option value="UNDER_REVIEW">UNDER REVIEW</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="ASSIGNED">ASSIGNED</option>
                <option value="IN_PROGRESS">IN PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="DUPLICATE">DUPLICATE</option>
              </select>

              <input
                type="text"
                placeholder="Audit reason (e.g. Field verification confirmed)"
                value={updateReason}
                onChange={(e) => setUpdateReason(e.target.value)}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E0',
                  fontSize: '13px',
                }}
              />

              <button
                onClick={handleUpdateStatus}
                disabled={isUpdating || selectedStatus === incident.status}
                style={{
                  backgroundColor:
                    selectedStatus === incident.status ? '#CBD5E0' : '#2B6CB0',
                  color: 'white',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor:
                    selectedStatus === incident.status ? 'not-allowed' : 'pointer',
                }}
              >
                {isUpdating ? 'Updating...' : 'Update Status'}
              </button>
            </div>
          ) : (
            <div style={{ fontSize: '12px', color: '#718096' }}>
              Notice: Citizens and non-operator roles cannot change operational status.
              Log in as an OPERATOR or ADMIN to perform lifecycle transitions.
            </div>
          )}
        </div>

        {/* Priority 4: Rescue Team Dispatch Panel */}
        {isAuthorized && teams.length > 0 && (
          <div
            style={{
              border: '1px solid #E2E8F0',
              borderRadius: '8px',
              padding: '16px',
              backgroundColor: '#F7FAFC',
              marginBottom: '20px',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '13px', color: '#2D3748', marginBottom: '8px' }}>
              Dispatch Rescue Team (Priority 4)
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E0',
                  fontSize: '12px',
                  flex: 1,
                }}
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.teamType} - {t.status})
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Dispatch notes / instructions"
                value={assignmentNotes}
                onChange={(e) => setAssignmentNotes(e.target.value)}
                style={{
                  flex: 1,
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E0',
                  fontSize: '12px',
                }}
              />
              <button
                onClick={handleAssignTeam}
                disabled={isAssigning}
                style={{
                  backgroundColor: '#805AD5',
                  color: 'white',
                  border: 'none',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {isAssigning ? 'Dispatching...' : 'Dispatch Team'}
              </button>
            </div>
          </div>
        )}

        {/* Priority 6: Audit History Timeline */}
        <div>
          <div
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#2D3748',
              marginBottom: '8px',
            }}
          >
            Status History & Audit Trail (Priority 6)
          </div>
          {historyLoading ? (
            <div style={{ fontSize: '12px', color: '#718096' }}>Loading audit trail...</div>
          ) : history.length === 0 ? (
            <div style={{ fontSize: '12px', color: '#718096' }}>
              No status changes recorded yet for this incident.
            </div>
          ) : (
            <div style={{ borderLeft: '2px solid #CBD5E0', paddingLeft: '12px' }}>
              {history.map((h) => (
                <div key={h.id} style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#2B6CB0' }}>
                    {h.previousStatus ? `${h.previousStatus} ➔ ` : 'Initial: '}
                    {h.newStatus}
                  </div>
                  <div style={{ fontSize: '11px', color: '#718096' }}>
                    By: {h.changedByUser?.displayName || 'System'} (
                    {h.changedByUser?.role || 'SYSTEM'}) •{' '}
                    {new Date(h.createdAt).toLocaleString()}
                  </div>
                  {h.reason && (
                    <div style={{ fontSize: '11px', color: '#4A5568', marginTop: '2px' }}>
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

