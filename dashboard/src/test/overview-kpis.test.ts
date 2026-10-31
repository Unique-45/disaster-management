import { describe, it, expect } from 'vitest';
import { IncidentReport } from '../types';
import { calculateFreshness } from '../lib/freshness';

describe('Overview KPIs and Aggregations', () => {
  const sampleIncidents: IncidentReport[] = [
    {
      id: 'inc-1',
      title: 'Landslide Blockage',
      incidentType: 'LANDSLIDE',
      severity: 'CRITICAL',
      status: 'VERIFIED',
      verified: true,
      latitude: 19.076,
      longitude: 72.8777,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      source: 'MOBILE_APP',
      syncStatus: 'SYNCED',
    },
    {
      id: 'inc-2',
      title: 'Flash Flood Warning',
      incidentType: 'FLOOD',
      severity: 'HIGH',
      status: 'RECEIVED',
      verified: false,
      latitude: 19.1,
      longitude: 72.88,
      createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
      source: 'CITIZEN_REPORT',
      syncStatus: 'SYNCED',
    },
    {
      id: 'inc-3',
      title: 'Tree Fallen',
      incidentType: 'OTHER',
      severity: 'LOW',
      status: 'RESOLVED',
      verified: true,
      latitude: 19.2,
      longitude: 72.9,
      createdAt: new Date(Date.now() - 25 * 3600 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 25 * 3600 * 1000).toISOString(),
      source: 'OPERATOR',
      syncStatus: 'SYNCED',
    },
    {
      id: 'inc-4',
      title: 'Building Collapse',
      incidentType: 'COLLAPSE',
      severity: 'CRITICAL',
      status: 'IN_PROGRESS',
      verified: false,
      latitude: 0,
      longitude: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      source: 'SOS_BEACON',
      syncStatus: 'PENDING',
    },
  ];

  it('correctly calculates total and active incidents', () => {
    const total = sampleIncidents.length;
    const active = sampleIncidents.filter((i) => !['RESOLVED', 'REJECTED', 'CLOSED'].includes(i.status)).length;
    expect(total).toBe(4);
    expect(active).toBe(3); // inc-1, inc-2, inc-4
  });

  it('accurately separates verified from unverified incidents', () => {
    const verifiedCount = sampleIncidents.filter((i) => i.verified).length;
    const unverifiedCount = sampleIncidents.filter((i) => !i.verified).length;
    expect(verifiedCount).toBe(2);
    expect(unverifiedCount).toBe(2);
    expect(verifiedCount + unverifiedCount).toBe(sampleIncidents.length);
  });

  it('accurately counts critical severity incidents', () => {
    const criticalCount = sampleIncidents.filter((i) => i.severity === 'CRITICAL').length;
    expect(criticalCount).toBe(2);
  });

  it('correctly aggregates freshness metrics', () => {
    const freshnessCounts = sampleIncidents.reduce(
      (acc, inc) => {
        const freshness = calculateFreshness(inc.updatedAt || inc.createdAt);
        acc[freshness] = (acc[freshness] || 0) + 1;
        return acc;
      },
      { CURRENT: 0, STALE: 0, EXPIRED: 0, UNKNOWN: 0 } as Record<string, number>
    );

    expect(freshnessCounts.CURRENT).toBe(2); // inc-1 and inc-4 (< 1h)
    expect(freshnessCounts.STALE).toBe(1);   // inc-2 (3 hours old)
    expect(freshnessCounts.EXPIRED).toBe(1); // inc-3 (25 hours old)
    expect(freshnessCounts.UNKNOWN).toBe(0);
  });

  it('correctly identifies incidents pending sync', () => {
    const pendingSyncCount = sampleIncidents.filter((i) => i.syncStatus === 'PENDING').length;
    expect(pendingSyncCount).toBe(1); // inc-4
  });
});
