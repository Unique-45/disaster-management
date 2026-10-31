import React from 'react';
import {
  IncidentStatus,
  VerificationStatus,
  FreshnessState,
  SeverityLevel,
} from '../types';

export function StatusBadge({ status }: { status: IncidentStatus }) {
  const styles: Record<IncidentStatus, { bg: string; text: string; border: string }> = {
    RECEIVED: { bg: '#EBF8FF', text: '#2B6CB0', border: '#BEE3F8' },
    UNDER_REVIEW: { bg: '#FEFCBF', text: '#B7791F', border: '#FAF089' },
    VERIFIED: { bg: '#C6F6D5', text: '#22543D', border: '#9AE6B4' },
    ASSIGNED: { bg: '#E9D8FD', text: '#553C9A', border: '#D6BCFA' },
    IN_PROGRESS: { bg: '#FEEBC8', text: '#C05621', border: '#FBD38D' },
    RESOLVED: { bg: '#EDF2F7', text: '#4A5568', border: '#CBD5E0' },
    REJECTED: { bg: '#FED7D7', text: '#9B2C2C', border: '#FEB2B2' },
    DUPLICATE: { bg: '#E2E8F0', text: '#718096', border: '#CBD5E0' },
  };

  const current = styles[status] || styles.RECEIVED;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: current.bg,
        color: current.text,
        border: `1px solid ${current.border}`,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
      }}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const styles: Record<VerificationStatus, { bg: string; text: string; border: string }> = {
    UNVERIFIED: { bg: '#FFF5F5', text: '#E53E3E', border: '#FEB2B2' },
    UNDER_REVIEW: { bg: '#FFFFF0', text: '#D69E2E', border: '#FAF089' },
    VERIFIED: { bg: '#F0FFF4', text: '#38A169', border: '#9AE6B4' },
    DISPUTED: { bg: '#FAF5FF', text: '#805AD5', border: '#D6BCFA' },
    REJECTED: { bg: '#FFF5F5', text: '#C53030', border: '#FEB2B2' },
    UNKNOWN: { bg: '#F7FAFC', text: '#718096', border: '#E2E8F0' },
  };

  const current = styles[status] || styles.UNKNOWN;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontWeight: 700,
        backgroundColor: current.bg,
        color: current.text,
        border: `1px solid ${current.border}`,
      }}
    >
      {status === 'UNVERIFIED' && '⚠️ '}
      {status === 'VERIFIED' && '✓ '}
      {status}
    </span>
  );
}

export function FreshnessBadge({ freshness }: { freshness?: FreshnessState }) {
  const state = freshness || 'UNKNOWN';
  const styles: Record<FreshnessState, { bg: string; text: string; dot: string }> = {
    CURRENT: { bg: '#E6FFFA', text: '#234E52', dot: '#319795' },
    CACHED: { bg: '#EBF8FF', text: '#2A4365', dot: '#3182CE' },
    STALE: { bg: '#FFFAF0', text: '#7B341E', dot: '#DD6B20' },
    EXPIRED: { bg: '#FFF5F5', text: '#742A2A', dot: '#E53E3E' },
    UNKNOWN: { bg: '#EDF2F7', text: '#4A5568', dot: '#A0AEC0' },
  };

  const current = styles[state] || styles.UNKNOWN;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        borderRadius: '12px',
        fontSize: '11px',
        fontWeight: 500,
        backgroundColor: current.bg,
        color: current.text,
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: current.dot,
        }}
      />
      {state}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: SeverityLevel }) {
  const styles: Record<SeverityLevel, { bg: string; text: string }> = {
    LOW: { bg: '#E2E8F0', text: '#4A5568' },
    MEDIUM: { bg: '#FEEBC8', text: '#C05621' },
    HIGH: { bg: '#FED7D7', text: '#C53030' },
    CRITICAL: { bg: '#9B2C2C', text: '#FFFFFF' },
    UNKNOWN: { bg: '#EDF2F7', text: '#718096' },
  };

  const current = styles[severity] || styles.UNKNOWN;

  return (
    <span
      style={{
        display: 'inline-flex',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontWeight: 700,
        backgroundColor: current.bg,
        color: current.text,
      }}
    >
      {severity}
    </span>
  );
}
