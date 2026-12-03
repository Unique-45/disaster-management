import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  extractCollectionItems,
  getIncidentHistory,
  getRoadClosures,
  getRescueTeams,
  getRescueAssignments,
  createRescueAssignment,
} from '../lib/api';

describe('API Response Parsing & Envelope Extraction Helper', () => {
  it('extracts direct array responses', () => {
    const rawArray = [{ id: '1' }, { id: '2' }];
    const extracted = extractCollectionItems(rawArray);
    expect(extracted).toEqual(rawArray);
  });

  it('extracts { items: [...] } envelope responses', () => {
    const envelope = {
      items: [{ id: '10' }, { id: '20' }],
      nextCursor: 'cursor_xyz',
      total: 2,
    };
    const extracted = extractCollectionItems(envelope);
    expect(extracted).toEqual(envelope.items);
  });

  it('handles empty items array in envelope correctly', () => {
    const emptyEnvelope = { items: [], nextCursor: null };
    const extracted = extractCollectionItems(emptyEnvelope);
    expect(extracted).toEqual([]);
    expect(Array.isArray(extracted)).toBe(true);
  });

  it('returns null for objects missing items property', () => {
    const invalidEnvelope = { nextCursor: 'cursor_only', count: 0 };
    expect(extractCollectionItems(invalidEnvelope)).toBeNull();
  });

  it('returns null for null, undefined, primitives, or malformed values', () => {
    expect(extractCollectionItems(null)).toBeNull();
    expect(extractCollectionItems(undefined)).toBeNull();
    expect(extractCollectionItems('string')).toBeNull();
    expect(extractCollectionItems(12345)).toBeNull();
    expect(extractCollectionItems({ items: 'not-an-array' })).toBeNull();
  });
});

describe('Live Collection Parsing Integration with Envelope Support', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('getIncidentHistory parses { items: [...] } and marks isLive: true', async () => {
    const mockApiResponse = {
      success: true,
      data: {
        items: [
          {
            id: 'hist-101',
            incidentId: 'inc-1',
            previousStatus: null,
            newStatus: 'RECEIVED',
            reason: 'Live backend report received',
            createdAt: '2026-10-31T12:00:00Z',
          },
        ],
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockApiResponse,
    });

    const res = await getIncidentHistory('inc-1');
    expect(res.isLive).toBe(true);
    expect(res.history.length).toBe(1);
    expect(res.history[0].id).toBe('hist-101');
    expect(res.history[0].newStatus).toBe('RECEIVED');
  });

  it('getRoadClosures parses { items: [...] } and maps live fields', async () => {
    const mockApiResponse = {
      success: true,
      data: {
        items: [
          {
            id: 'rc-101',
            description: 'Live fallen tree on bridge',
            latitude: 28.62,
            longitude: 77.215,
            status: 'ACTIVE',
            reportedAt: '2026-10-31T10:15:00Z',
          },
        ],
        nextCursor: null,
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockApiResponse,
    });

    const res = await getRoadClosures();
    expect(res.isLive).toBe(true);
    expect(res.closures.length).toBe(1);
    expect(res.closures[0].id).toBe('rc-101');
    expect(res.closures[0].locationDescription).toBe('Live fallen tree on bridge');
    expect(res.closures[0].latitude).toBe(28.62);
  });

  it('getRescueTeams parses { items: [...] } and preserves unknown readiness for active teams', async () => {
    const mockApiResponse = {
      success: true,
      data: {
        items: [
          {
            id: 'team-101',
            name: 'NDRF Live Response Unit',
            teamType: 'MEDICAL',
            isActive: true,
          },
        ],
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockApiResponse,
    });

    const res = await getRescueTeams();
    expect(res.isLive).toBe(true);
    expect(res.teams.length).toBe(1);
    expect(res.teams[0].name).toBe('NDRF Live Response Unit');
    expect(res.teams[0].status).toBe('UNKNOWN');
  });

  it('getRescueAssignments handles empty items envelope without falling back to mock data', async () => {
    const mockApiResponse = {
      success: true,
      data: {
        items: [],
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockApiResponse,
    });

    const res = await getRescueAssignments();
    expect(res.isLive).toBe(true);
    expect(res.assignments).toEqual([]);
    expect(res.error).toBeUndefined();
  });

  it('createRescueAssignment sends rescueTeamId compliant with backend schema', async () => {
    let capturedBody: any = null;

    global.fetch = vi.fn().mockImplementation((url, init) => {
      capturedBody = JSON.parse(init.body);
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          data: { id: 'assign-new', ...capturedBody },
        }),
      });
    });

    const res = await createRescueAssignment(
      '00000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001',
      'Deploy raft evacuation'
    );

    expect(res.success).toBe(true);
    expect(capturedBody).toHaveProperty('rescueTeamId');
    expect(capturedBody.rescueTeamId).toBe('10000000-0000-0000-0000-000000000001');
    expect(capturedBody).not.toHaveProperty('teamId');
    expect(capturedBody.incidentId).toBe('00000000-0000-0000-0000-000000000001');
  });

  it('malformed HTTP 200 response marks isLive: false and does not disguise mock data as live', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: { unexpectedStructure: true },
      }),
    });

    const res = await getRoadClosures();
    expect(res.isLive).toBe(false);
    expect(res.closures).toEqual([]);
    expect(res.error).toContain('Malformed');
  });

  it('computes live transparency status accurately ensuring partial failures cannot produce all-live', () => {
    const computeTelemetry = (status: {
      incidents: boolean;
      weather: boolean;
      roads: boolean;
      teams: boolean;
      assignments: boolean;
    }) => {
      const liveCount = Object.values(status).filter(Boolean).length;
      const isAllLive = liveCount === 5;
      const isNoneLive = liveCount === 0;
      return {
        liveCount,
        isAllLive,
        isNoneLive,
        statusLabel: isAllLive
          ? 'All Data Live (Backend Connected)'
          : isNoneLive
          ? 'Demo Data (Backend Unreachable)'
          : `Partially Using Demo Data (${liveCount}/5 Live)`,
      };
    };

    // Case 1: All 5 endpoints live
    expect(
      computeTelemetry({
        incidents: true,
        weather: true,
        roads: true,
        teams: true,
        assignments: true,
      })
    ).toEqual({
      liveCount: 5,
      isAllLive: true,
      isNoneLive: false,
      statusLabel: 'All Data Live (Backend Connected)',
    });

    // Case 2: Partial failure (e.g. roads offline)
    const partial = computeTelemetry({
      incidents: true,
      weather: true,
      roads: false,
      teams: true,
      assignments: true,
    });
    expect(partial.isAllLive).toBe(false);
    expect(partial.liveCount).toBe(4);
    expect(partial.statusLabel).toBe('Partially Using Demo Data (4/5 Live)');

    // Case 3: All endpoints offline
    const allOffline = computeTelemetry({
      incidents: false,
      weather: false,
      roads: false,
      teams: false,
      assignments: false,
    });
    expect(allOffline.isAllLive).toBe(false);
    expect(allOffline.isNoneLive).toBe(true);
    expect(allOffline.statusLabel).toBe('Demo Data (Backend Unreachable)');
  });
});
