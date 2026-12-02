import { afterEach, describe, expect, it, vi } from 'vitest';
import { getIncidents, getLiveLocations, setCurrentSession } from '../lib/api';
import { isValidMapCoordinate, partitionMappedIncidents } from '../components/MapComponent';
import type { IncidentReport } from '../types';

afterEach(() => {
  setCurrentSession(null);
  vi.unstubAllGlobals();
});

describe('Map coordinate validation and real-time API integration', () => {
  it('excludes null, NaN, out-of-bounds, and (0, 0) coordinates from tactical map', () => {
    expect(isValidMapCoordinate(0, 0)).toBe(false);
    expect(isValidMapCoordinate(null, 77.2)).toBe(false);
    expect(isValidMapCoordinate(28.6, undefined)).toBe(false);
    expect(isValidMapCoordinate(91, 77.2)).toBe(false);
    expect(isValidMapCoordinate(28.6139, 77.209)).toBe(true);

    const sample: IncidentReport[] = [
      {
        id: '1',
        incidentType: 'FLOOD',
        description: 'Zero default',
        latitude: 0,
        longitude: 0,
        severity: 'HIGH',
        status: 'RECEIVED',
        verificationStatus: 'UNVERIFIED',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: '2',
        incidentType: 'FIRE',
        description: 'Valid Delhi GPS',
        latitude: 28.6139,
        longitude: 77.209,
        severity: 'CRITICAL',
        status: 'RECEIVED',
        verificationStatus: 'UNVERIFIED',
        createdAt: '2026-12-01T10:01:00.000Z',
      },
      {
        id: '3',
        incidentType: 'MEDICAL',
        description: 'Missing GPS',
        latitude: null,
        longitude: null,
        severity: 'MEDIUM',
        status: 'RECEIVED',
        verificationStatus: 'UNVERIFIED',
        createdAt: '2026-12-01T10:02:00.000Z',
      },
    ];

    const result = partitionMappedIncidents(sample);
    expect(result.mapped).toHaveLength(1);
    expect(result.mapped[0].id).toBe('2');
    expect(result.unmappedCount).toBe(2);
  });

  it('requests includeLocations=true and limit=100 in getIncidents by default', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);
    setCurrentSession({
      token: 'admin-token',
      user: { id: 'admin-1', role: 'ADMIN' },
    });

    await getIncidents();
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('includeLocations=true');
    expect(calledUrl).toContain('limit=100');
  });

  it('parses live rescue team and citizen locations from /v1/operations/live-locations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            rescueTeams: [
              {
                teamId: 'team-1',
                teamName: 'NDRF Alpha',
                teamType: 'GENERAL',
                availability: 'AVAILABLE',
                latitude: 28.62,
                longitude: 77.21,
                locationUpdatedAt: '2026-12-01T10:05:00.000Z',
              },
            ],
            citizens: [
              {
                userId: 'cit-1',
                displayName: 'Citizen 1',
                latitude: 28.61,
                longitude: 77.22,
                capturedAt: '2026-12-01T10:05:00.000Z',
              },
            ],
          },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await getLiveLocations();
    expect(res.isLive).toBe(true);
    expect(res.data.rescueTeams).toHaveLength(1);
    expect(res.data.citizens).toHaveLength(1);
  });
});
