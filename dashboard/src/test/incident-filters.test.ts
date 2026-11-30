import { describe, it, expect } from 'vitest';
import { Incident } from '../types';

describe('Incident Filtering and Search Logic', () => {
  const incidents: Incident[] = [
    {
      id: 'inc-101',
      title: 'Bridge Structural Failure',
      incidentType: 'COLLAPSE',
      severity: 'CRITICAL',
      status: 'VERIFIED',
      verified: true,
      latitude: 19.07,
      longitude: 72.87,
      createdAt: '2026-10-31T10:00:00Z',
      source: 'MOBILE_APP',
    },
    {
      id: 'inc-102',
      title: 'Waterlogging on Highway',
      incidentType: 'FLOOD',
      severity: 'HIGH',
      status: 'REPORTED',
      verified: false,
      latitude: 19.08,
      longitude: 72.88,
      createdAt: '2026-10-31T11:00:00Z',
      source: 'CITIZEN_REPORT',
    },
    {
      id: 'inc-103',
      title: 'Medical Evacuation Needed',
      incidentType: 'MEDICAL',
      severity: 'CRITICAL',
      status: 'IN_PROGRESS',
      verified: true,
      latitude: 19.09,
      longitude: 72.89,
      createdAt: '2026-10-31T12:00:00Z',
      source: 'SOS_BEACON',
    },
    {
      id: 'inc-104',
      title: 'Minor Street Flooding',
      incidentType: 'FLOOD',
      severity: 'LOW',
      status: 'RESOLVED',
      verified: false,
      latitude: 19.10,
      longitude: 72.90,
      createdAt: '2026-10-31T13:00:00Z',
      source: 'CITIZEN_REPORT',
    },
  ];

  it('filters incidents by search keyword across title, id, and type', () => {
    const query = 'Bridge';
    const filtered = incidents.filter(
      (i) =>
        i.title.toLowerCase().includes(query.toLowerCase()) ||
        i.id.toLowerCase().includes(query.toLowerCase()) ||
        i.incidentType.toLowerCase().includes(query.toLowerCase())
    );
    expect(filtered.length).toBe(1);
    expect(filtered[0].id).toBe('inc-101');
  });

  it('filters incidents by status', () => {
    const statusFilter = 'IN_PROGRESS';
    const filtered = incidents.filter((i) => i.status === statusFilter);
    expect(filtered.length).toBe(1);
    expect(filtered[0].id).toBe('inc-103');
  });

  it('filters incidents by severity level', () => {
    const severityFilter = 'CRITICAL';
    const filtered = incidents.filter((i) => i.severity === severityFilter);
    expect(filtered.length).toBe(2);
    expect(filtered.map((i) => i.id)).toEqual(['inc-101', 'inc-103']);
  });

  it('filters incidents by incident type', () => {
    const typeFilter = 'FLOOD';
    const filtered = incidents.filter((i) => i.incidentType === typeFilter);
    expect(filtered.length).toBe(2);
    expect(filtered.map((i) => i.id)).toEqual(['inc-102', 'inc-104']);
  });

  it('filters strictly by verification state', () => {
    const verifiedOnly = incidents.filter((i) => i.verified);
    expect(verifiedOnly.length).toBe(2);
    expect(verifiedOnly.every((i) => i.verified)).toBe(true);

    const unverifiedOnly = incidents.filter((i) => !i.verified);
    expect(unverifiedOnly.length).toBe(2);
    expect(unverifiedOnly.every((i) => !i.verified)).toBe(true);
  });
});
