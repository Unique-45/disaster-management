import {
  IncidentReport,
  IncidentStatus,
  IncidentStatusHistory,
  WeatherAlert,
  RoadClosure,
  RescueTeam,
  RescueAssignment,
  AuthSession,
  LiveLocationsResponse,
} from '../types';
import { calculateIncidentFreshness } from './freshness';
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') || '/backend/api';
let authToken: string | null = null;
let currentSession: AuthSession | null = null;

export function setAuthToken(token: string | null) { authToken = token; }
export function getAuthToken() { return authToken; }
export function getCurrentSession() { return currentSession; }

export function setCurrentSession(session: AuthSession | null) {
  currentSession = session;
  setAuthToken(session?.token ?? null);
}

export async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; isMock: boolean; error?: string }> {
  const url = `${BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');

  if (options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    // In browser environment use AbortController timeout; avoid JSDOM polyfill conflict with Node fetch during test runs
    let signal: any = options.signal;
    let timeout: any = null;
    if (!signal && typeof window !== 'undefined' && !(globalThis as any).process?.env?.VITEST) {
      const controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), 6000);
      signal = controller.signal;
    }

    const response = await fetch(url, {
      ...options,
      headers,
      signal,
    });
    if (timeout) clearTimeout(timeout);

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const message =
        errorBody?.error?.message ||
        `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(message);
    }

    const json = await response.json();
    if (json.success !== true || json.data == null) throw new Error('Invalid service response.');
    return { data: json.data as T, isMock: false };
  } catch (err: any) {
    // Return error information so callers can choose to use graceful fallback
    return {
      data: null as any,
      isMock: true,
      error: err?.message || 'Network request failed',
    };
  }
}

/**
 * Priority 1 & 2: Incidents List & Filtering
 */
export async function getIncidents(filters?: {
  status?: string;
  severity?: string;
  type?: string;
  limit?: number;
  includeLocations?: boolean;
}): Promise<{ incidents: IncidentReport[]; isLive: boolean; error?: string }> {
  const query = new URLSearchParams();
  query.set('limit', (filters?.limit ?? 100).toString());
  if (filters?.includeLocations !== false) {
    query.set('includeLocations', 'true');
  }
  if (filters?.status && filters.status !== 'ALL') query.set('status', filters.status);
  if (filters?.severity && filters.severity !== 'ALL') query.set('severity', filters.severity);
  if (filters?.type && filters.type !== 'ALL') query.set('incidentType', filters.type);

  const queryStr = query.toString() ? `?${query.toString()}` : '';
  const result = await request<{ items: any[]; total?: number }>(
    `/v1/emergencies${queryStr}`
  );

  if (!result.error && result.data?.items) {
    const incidents: IncidentReport[] = result.data.items.map((raw: any) => ({
      id: raw.id || raw.clientSubmissionId,
      clientSubmissionId: raw.clientSubmissionId || raw.id,
      incidentType: raw.incidentType || raw.type || 'OTHER',
      reportKind: raw.reportKind === 'QUICK_SOS' ? 'QUICK_SOS' : 'STANDARD',
      description: raw.description || '',
      latitude: raw.latitude !== null && raw.latitude !== undefined ? Number(raw.latitude) : null,
      longitude: raw.longitude !== null && raw.longitude !== undefined ? Number(raw.longitude) : null,
      severity: raw.severity === 'MEDIUM' ? 'MEDIUM' : raw.severity || 'UNKNOWN',
      status: raw.status || 'RECEIVED',
      verificationStatus: raw.verificationStatus || 'UNVERIFIED',
      createdAt: raw.createdAt || new Date().toISOString(),
      receivedAt: raw.receivedAt,
      locationCapturedAt: raw.locationCapturedAt,
      locationSource: raw.locationSource,
      photoReference: raw.photoReference,
      reporter: raw.reporter,
      freshness: calculateIncidentFreshness(raw.receivedAt || raw.createdAt),
    }));

    return { incidents, isLive: true };
  }

  return { incidents: [], isLive: false, error: result.error };

}

/**
 * Priority 2: Incident Details
 */
export async function getIncidentById(
  id: string
): Promise<{ incident: IncidentReport | null; isLive: boolean; error?: string }> {
  const result = await request<any>(`/v1/emergencies/${id}`);

  if (!result.error && result.data) {
    const raw = result.data;
    const incident: IncidentReport = {
      id: raw.id,
      clientSubmissionId: raw.clientSubmissionId,
      incidentType: raw.incidentType || raw.type || 'OTHER',
      reportKind: raw.reportKind === 'QUICK_SOS' ? 'QUICK_SOS' : 'STANDARD',
      description: raw.description || '',
      latitude: raw.latitude !== null && raw.latitude !== undefined ? Number(raw.latitude) : null,
      longitude: raw.longitude !== null && raw.longitude !== undefined ? Number(raw.longitude) : null,
      severity: raw.severity || 'UNKNOWN',
      status: raw.status || 'RECEIVED',
      verificationStatus: raw.verificationStatus || 'UNVERIFIED',
      createdAt: raw.createdAt || new Date().toISOString(),
      receivedAt: raw.receivedAt,
      locationCapturedAt: raw.locationCapturedAt,
      locationSource: raw.locationSource,
      photoReference: raw.photoReference,
      reporter: raw.reporter,
      freshness: calculateIncidentFreshness(raw.receivedAt || raw.createdAt),
    };
    return { incident, isLive: true };
  }

  return { incident: null, isLive: false, error: result.error };
}

/**
 * Priority 2: Incident Status Update (Role-Protected)
 */
export async function updateIncidentStatus(
  id: string,
  status: IncidentStatus,
  reason?: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  const result = await request<any>(`/v1/emergencies/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason: reason || 'Status updated via government dashboard' }),
  });

  if (result.error) {
    return { success: false, error: result.error };
  }
  return { success: true, data: result.data };
}

/**
 * Small reusable, properly typed helper that supports:
 * 1. Direct array responses, if supported by existing contracts.
 * 2. Backend envelope responses containing data.items.
 * Returns null if data is null, undefined, or missing an items array.
 */
export function extractCollectionItems<T>(data: unknown): T[] | null {
  if (data === null || data === undefined) {
    return null;
  }
  if (Array.isArray(data)) {
    return data as T[];
  }
  if (typeof data === 'object' && data !== null && 'items' in data) {
    const items = (data as { items: unknown }).items;
    if (Array.isArray(items)) {
      return items as T[];
    }
  }
  return null;
}

/**
 * Priority 6: Incident Status History (Audit Trail)
 */
export async function getIncidentHistory(
  id: string
): Promise<{ history: IncidentStatusHistory[]; isLive: boolean; error?: string }> {
  const result = await request<any>(`/v1/emergencies/${id}/history`);

  if (!result.error) {
    const items = extractCollectionItems<any>(result.data);
    if (items !== null) {
      const history: IncidentStatusHistory[] = items.map((raw: any) => ({
        id: raw.id,
        incidentId: raw.incidentId,
        previousStatus: raw.previousStatus ?? raw.fromStatus ?? null,
        newStatus: raw.newStatus || raw.toStatus || 'RECEIVED',
        changedByUserId: raw.changedByUserId,
        changedByUser: raw.changedByUser || null,
        reason: raw.reason || null,
        requestId: raw.requestId || null,
        createdAt: raw.createdAt || new Date().toISOString(),
      }));
      return { history, isLive: true };
    }
    return {
      history: [],
      isLive: false,
      error: 'Malformed history response from backend: expected array or items collection',
    };
  }

  return {
    history: [],
    isLive: false,
    error: result.error,
  };
}

/**
 * Priority 5: Weather Alerts
 */
export async function getWeatherAlerts(): Promise<{
  alerts: WeatherAlert[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<{ items: any[]; total?: number; sourceKind?: string; feedState?: string }>(
    `/weather/alerts`
  );

  if (!result.error && result.data?.items) {
    const alerts: WeatherAlert[] = result.data.items.map((raw: any) => ({
      id: raw.id,
      source: result.data?.sourceKind === 'DEMO' ? 'Simulated weather feed' : raw.source,
      sourceAlertId: raw.sourceAlertId,
      alertType: raw.alertType,
      severity: raw.severity,
      headline: raw.headline || raw.title || `${raw.severity} ${raw.alertType} Warning`,
      description: raw.description,
      instructions: raw.instructions,
      areaDescription: raw.areaDescription || raw.coverage,
      coverage: raw.coverage,
      latitude: raw.latitude,
      longitude: raw.longitude,
      issuedAt: raw.issuedAt,
      expiresAt: raw.expiresAt,
      status: raw.status,
      fetchedAt: raw.fetchedAt,
    }));
    return {
      alerts, isLive: result.data.feedState !== 'CACHED' && result.data.sourceKind !== 'DEMO',
      error: result.data.feedState === 'CACHED' ? 'Showing saved weather alerts.' : undefined
    };
  }

  return { alerts: [], isLive: false, error: result.error };
}

/**
 * Priority 5: Road Closures
 */
export async function getRoadClosures(): Promise<{
  closures: RoadClosure[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<any>(`/road-closures`);

  if (!result.error) {
    const items = extractCollectionItems<any>(result.data);
    if (items !== null) {
      const closures: RoadClosure[] = items.map((raw: any) => ({
        id: raw.id,
        locationDescription:
          raw.description || raw.locationDescription || 'Road segment blocked',
        latitude: Number(raw.latitude),
        longitude: Number(raw.longitude),
        radiusMeters: Number(raw.radiusMeters || 100),
        status: raw.status || 'CONFIRMED',
        reportedAt: raw.reportedAt || raw.createdAt || new Date().toISOString(),
        clearedAt: raw.clearedAt,
      }));
      return { closures, isLive: true };
    }
    return {
      closures: [],
      isLive: false,
      error: 'Malformed road closures response from backend: expected array or items collection',
    };
  }

  return { closures: [], isLive: false, error: result.error };
}

/**
 * Priority 4: Rescue Teams
 */
export async function getRescueTeams(): Promise<{
  teams: RescueTeam[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<any>(`/v1/rescue-teams`);

  if (!result.error) {
    const items = extractCollectionItems<any>(result.data);
    if (items !== null) {
      const teams: RescueTeam[] = items.map((raw: any) => {
        const availability = raw.availability as RescueTeam['availabilityStatus'] | undefined;
        const derivedStatus: RescueTeam['status'] =
          raw.status ??
          (!raw.isActive
            ? 'OFFLINE'
            : availability === 'BUSY'
            ? 'DISPATCHED'
            : availability === 'OFF_DUTY'
            ? 'OFF_DUTY'
            : 'AVAILABLE');
        return {
          id: raw.id,
          name: raw.name,
          teamType: raw.teamType || 'GENERAL',
          status: derivedStatus,
          availabilityStatus: availability,
          contactInfo: raw.contactInfo || null,
          baseLocation: raw.baseLocation || null,
          latitude: raw.latitude !== null && raw.latitude !== undefined ? Number(raw.latitude) : null,
          longitude: raw.longitude !== null && raw.longitude !== undefined ? Number(raw.longitude) : null,
          locationUpdatedAt: raw.locationUpdatedAt || null,
        };
      });
      return { teams, isLive: true };
    }
    return {
      teams: [],
      isLive: false,
      error: 'Malformed rescue teams response from backend: expected array or items collection',
    };
  }

  return { teams: [], isLive: false, error: result.error };
}

/**
 * Priority 4: Rescue Assignments
 */
export async function getRescueAssignments(): Promise<{
  assignments: RescueAssignment[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<any>(`/v1/rescue-assignments`);

  if (!result.error) {
    const items = extractCollectionItems<any>(result.data);
    if (items !== null) {
      const assignments: RescueAssignment[] = items.map((raw: any) => ({
        id: raw.id,
        incidentId: raw.incidentId,
        teamId: raw.rescueTeamId || raw.teamId || raw.rescueTeam?.id || '',
        status: raw.status || 'ASSIGNED',
        assignedAt: raw.assignedAt || raw.createdAt || new Date().toISOString(),
        acknowledgedAt: raw.acknowledgedAt,
        completedAt: raw.completedAt,
        notes: raw.notes || null,
        incident: raw.incident,
        team: raw.rescueTeam
          ? {
              id: raw.rescueTeam.id,
              name: raw.rescueTeam.name,
              teamType: raw.rescueTeam.teamType,
              status: 'DISPATCHED',
            }
          : undefined,
      }));
      return { assignments, isLive: true };
    }
    return {
      assignments: [],
      isLive: false,
      error: 'Malformed rescue assignments response from backend: expected array or items collection',
    };
  }

  return { assignments: [], isLive: false, error: result.error };
}

/**
 * Priority 4: Create Rescue Assignment
 */
export async function createRescueAssignment(
  incidentId: string,
  teamId: string,
  notes?: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  const result = await request<any>(`/v1/rescue-assignments`, {
    method: 'POST',
    body: JSON.stringify({
      incidentId,
      rescueTeamId: teamId,
      notes: notes || undefined,
    }),
  });

  if (result.error) {
    return { success: false, error: result.error };
  }
  return { success: true, data: result.data };
}

export async function signIn(email: string, password: string) {
  const result = await request<AuthSession>('/v1/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password, surface: 'admin' })
  });
  if (!result.data?.token || !['ADMIN', 'OPERATOR'].includes(result.data.user?.role)) {
    return { session: null, error: result.error ?? 'This account cannot access the Admin Dashboard.' };
  }
  setCurrentSession(result.data);
  return { session: result.data };
}

export async function signOut() {
  const result = await request('/v1/auth/logout', { method: 'POST' });
  if (!result.error) setCurrentSession(null);
  return result.error;
}

export async function getLiveLocations(): Promise<{
  data: LiveLocationsResponse;
  isLive: boolean;
  error?: string;
}> {
  const result = await request<LiveLocationsResponse>('/v1/operations/live-locations');
  if (!result.error && result.data) {
    return {
      data: {
        rescueTeams: Array.isArray(result.data.rescueTeams) ? result.data.rescueTeams : [],
        citizens: Array.isArray(result.data.citizens) ? result.data.citizens : [],
      },
      isLive: true,
    };
  }
  return {
    data: { rescueTeams: [], citizens: [] },
    isLive: false,
    error: result.error,
  };
}

export type RealtimeEventMessage = {
  type: string;
  timestamp: string;
  payload: Record<string, unknown>;
};

export function subscribeRealtimeStream(options: {
  token: string;
  onEvent: (event: RealtimeEventMessage) => void;
  onConnectionChange?: (state: 'connected' | 'reconnecting' | 'disconnected') => void;
}): () => void {
  let active = true;
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  async function connect() {
    if (!active) return;
    controller = new AbortController();
    try {
      const response = await fetch(`${BASE_URL}/v1/realtime/stream`, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${options.token}`,
        },
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Stream HTTP ${response.status}`);
      }

      attempt = 0;
      options.onConnectionChange?.('connected');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (active) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          let eventType = 'message';
          const dataLines: string[] = [];
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (dataLines.length === 0 || eventType === 'connected') continue;
          try {
            const parsed = JSON.parse(dataLines.join('\n')) as RealtimeEventMessage;
            options.onEvent({
              type: parsed.type || eventType,
              timestamp: parsed.timestamp || new Date().toISOString(),
              payload: parsed.payload ?? {},
            });
          } catch {
            // Skip malformed SSE frames
          }
        }
      }
    } catch {
      // Handled by reconnect backoff below unless aborted
    }

    if (!active) {
      options.onConnectionChange?.('disconnected');
      return;
    }

    attempt += 1;
    options.onConnectionChange?.('reconnecting');
    const delayMs = Math.min(30_000, 1500 * Math.pow(2, Math.min(attempt - 1, 4)));
    retryTimer = setTimeout(() => {
      void connect();
    }, delayMs);
  }

  void connect();

  return () => {
    active = false;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
  };
}
