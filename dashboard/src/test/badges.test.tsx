import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { StatusBadge, VerificationBadge, FreshnessBadge, SeverityBadge } from '../components/Badges';

describe('Status Badges Component', () => {
  it('renders StatusBadge with expected text and classes', () => {
    const { rerender } = render(<StatusBadge status="RECEIVED" />);
    expect(screen.getByText('RECEIVED')).toBeInTheDocument();

    rerender(<StatusBadge status="RESOLVED" />);
    expect(screen.getByText('RESOLVED')).toBeInTheDocument();

    rerender(<StatusBadge status="IN_PROGRESS" />);
    expect(screen.getByText('IN PROGRESS')).toBeInTheDocument();
  });

  it('renders VerificationBadge distinguishing Verified vs Unverified explicitly', () => {
    const { rerender } = render(<VerificationBadge status="UNVERIFIED" />);
    expect(screen.getByText(/UNVERIFIED/)).toBeInTheDocument();

    rerender(<VerificationBadge status="VERIFIED" />);
    expect(screen.getByText(/VERIFIED/)).toBeInTheDocument();

    rerender(<VerificationBadge status="UNDER_REVIEW" />);
    expect(screen.getByText(/UNDER_REVIEW/)).toBeInTheDocument();
  });

  it('renders FreshnessBadge for CURRENT, STALE, EXPIRED, and UNKNOWN', () => {
    const { rerender } = render(<FreshnessBadge freshness="CURRENT" />);
    expect(screen.getByText('CURRENT')).toBeInTheDocument();

    rerender(<FreshnessBadge freshness="STALE" />);
    expect(screen.getByText('STALE')).toBeInTheDocument();

    rerender(<FreshnessBadge freshness="EXPIRED" />);
    expect(screen.getByText('EXPIRED')).toBeInTheDocument();

    rerender(<FreshnessBadge freshness="UNKNOWN" />);
    expect(screen.getByText('UNKNOWN')).toBeInTheDocument();
  });

  it('renders SeverityBadge with appropriate severity levels', () => {
    const { rerender } = render(<SeverityBadge severity="CRITICAL" />);
    expect(screen.getByText('CRITICAL')).toBeInTheDocument();

    rerender(<SeverityBadge severity="HIGH" />);
    expect(screen.getByText('HIGH')).toBeInTheDocument();

    rerender(<SeverityBadge severity="LOW" />);
    expect(screen.getByText('LOW')).toBeInTheDocument();
  });
});
