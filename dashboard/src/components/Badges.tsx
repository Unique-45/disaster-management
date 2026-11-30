import React from 'react';
import {
  IncidentStatus,
  VerificationStatus,
  FreshnessState,
  SeverityLevel,
} from '../types';

export function StatusBadge({ status }: { status: IncidentStatus }) {
  const styles: Record<
    IncidentStatus,
    { bg: string; text: string; border: string; dot: string }
  > = {
    RECEIVED: {
      bg: '#EFF6FF',
      text: '#1E40AF',
      border: '#BFDBFE',
      dot: '#3B82F6',
    },
    UNDER_REVIEW: {
      bg: '#FFFBEB',
      text: '#92400E',
      border: '#FDE68A',
      dot: '#F59E0B',
    },
    VERIFIED: {
      bg: '#F0FDFA',
      text: '#0F766E',
      border: '#99F6E4',
      dot: '#0D9488',
    },
    ASSIGNED: {
      bg: '#FAF5FF',
      text: '#6B21A8',
      border: '#E9D5FF',
      dot: '#A855F7',
    },
    IN_PROGRESS: {
      bg: '#FFF7ED',
      text: '#9A3412',
      border: '#FFEDD5',
      dot: '#F97316',
    },
    RESOLVED: {
      bg: '#F8FAFC',
      text: '#475569',
      border: '#E2E8F0',
      dot: '#94A3B8',
    },
    REJECTED: {
      bg: '#FEF2F2',
      text: '#991B1B',
      border: '#FECACA',
      dot: '#EF4444',
    },
    DUPLICATE: {
      bg: '#F1F5F9',
      text: '#64748B',
      border: '#CBD5E1',
      dot: '#94A3B8',
    },
  };

  const current = styles[status] || styles.RECEIVED;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: current.bg,
        color: current.text,
        border: `1px solid ${current.border}`,
        letterSpacing: '0.4px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <span
        style={{
          width: '5px',
          height: '5px',
          borderRadius: '50%',
          backgroundColor: current.dot,
        }}
      />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const styles: Record<
    VerificationStatus,
    { bg: string; text: string; border: string }
  > = {
    UNVERIFIED: { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA' },
    UNDER_REVIEW: { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A' },
    VERIFIED: { bg: '#F0FDFA', text: '#0D9488', border: '#99F6E4' },
    DISPUTED: { bg: '#FAF5FF', text: '#7E22CE', border: '#E9D5FF' },
    REJECTED: { bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' },
    UNKNOWN: { bg: '#F8FAFC', text: '#64748B', border: '#E2E8F0' },
  };

  const current = styles[status] || styles.UNKNOWN;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '2px 8px',
        borderRadius: '4px',
        fontSize: '11px',
        fontWeight: 700,
        backgroundColor: current.bg,
        color: current.text,
        border: `1px solid ${current.border}`,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        letterSpacing: '0.3px',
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
  const styles: Record<
    FreshnessState,
    { bg: string; text: string; dot: string; border: string }
  > = {
    CURRENT: {
      bg: '#F0FDF4',
      text: '#166534',
      dot: '#16A34A',
      border: '#BBF7D0',
    },
    CACHED: {
      bg: '#EFF6FF',
      text: '#1E40AF',
      dot: '#3B82F6',
      border: '#BFDBFE',
    },
    STALE: {
      bg: '#FFF7ED',
      text: '#9A3412',
      dot: '#EA580C',
      border: '#FED7AA',
    },
    EXPIRED: {
      bg: '#FEF2F2',
      text: '#991B1B',
      dot: '#DC2626',
      border: '#FECACA',
    },
    UNKNOWN: {
      bg: '#F8FAFC',
      text: '#64748B',
      dot: '#94A3B8',
      border: '#E2E8F0',
    },
  };

  const current = styles[state] || styles.UNKNOWN;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '2px 8px',
        borderRadius: '12px',
        fontSize: '11px',
        fontWeight: 600,
        backgroundColor: current.bg,
        color: current.text,
        border: `1px solid ${current.border}`,
        fontFamily: 'system-ui, -apple-system, sans-serif',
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
  const styles: Record<
    SeverityLevel,
    { bg: string; text: string; border: string }
  > = {
    LOW: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
    MEDIUM: { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A' },
    HIGH: { bg: '#FFF7ED', text: '#C2410C', border: '#FFEDD5' },
    CRITICAL: { bg: '#DC2626', text: '#FFFFFF', border: '#B91C1C' },
    UNKNOWN: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  };

  const current = styles[severity] || styles.UNKNOWN;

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
        fontFamily: 'system-ui, -apple-system, sans-serif',
        letterSpacing: '0.4px',
      }}
    >
      {severity}
    </span>
  );
}
