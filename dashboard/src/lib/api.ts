import {
  IncidentReport,
  IncidentStatus,
  IncidentStatusHistory,
  WeatherAlert,
  RoadClosure,
  RescueTeam,
  RescueAssignment,
  AuthSession,
} from '../types';
import { calculateIncidentFreshness } from './freshness';
import {
  MOCK_INCIDENTS,
  MOCK_HISTORY,
  MOCK_WEATHER_ALERTS,
  MOCK_ROAD_CLOSURES,
  MOCK_RESCUE_TEAMS,
  MOCK_RESCUE_ASSIGNMENTS,
} from './mockData';

const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ||
  'http://localhost:3000/api';

let authToken: string | null = null;
let currentSession: AuthSession | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      localStorage.setItem('dashboard_auth_token', token);
    } else {
      localStorage.removeItem('dashboard_auth_token');
    }
  }
}

export function getAuthToken(): string | null {
  if (!authToken && typeof window !== 'undefined') {
    authToken = localStorage.getItem('dashboard_auth_token');
  }
  return authToken;
}

export function getCurrentSession(): AuthSession | null {
  if (!currentSession && typeof window !== 'undefined') {
    const saved = localStorage.getItem('dashboard_session');
    if (saved) {
      try {
        currentSession = JSON.parse(saved);
      } catch (_) {}
    }
  }
  return currentSession;
}

export function setCurrentSession(session: AuthSession | null) {
  currentSession = session;
  if (typeof window !== 'undefined') {
    if (session) {
      localStorage.setItem('dashboard_session', JSON.stringify(session));
      setAuthToken(session.token);
    } else {
      localStorage.removeItem('dashboard_session');
      setAuthToken(null);
    }
  }
}

async function request<T>(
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const message =
        errorBody?.error?.message ||
        `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(message);
    }

    const json = await response.json();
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
}): Promise<{ incidents: IncidentReport[]; isLive: boolean; error?: string }> {
  const query = new URLSearchParams();
  if (filters?.limit) query.set('limit', filters.limit.toString());
  if (filters?.status && filters.status !== 'ALL') query.set('status', filters.status);
  if (filters?.severity && filters.severity !== 'ALL') query.set('severity', filters.severity);
  if (filters?.type && filters.type !== 'ALL') query.set('type', filters.type);

  const queryStr = query.toString() ? `?${query.toString()}` : '';
  const result = await request<{ items: any[]; total?: number }>(
    `/emergencies${queryStr}`
  );

  if (!result.error && result.data?.items) {
    const incidents: IncidentReport[] = result.data.items.map((raw: any) => ({
      id: raw.id || raw.clientSubmissionId,
      clientSubmissionId: raw.clientSubmissionId || raw.id,
      incidentType: raw.incidentType || raw.type || 'OTHER',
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

  // Graceful demo fallback with calculated freshness
  let filteredMock = [...MOCK_INCIDENTS];
  if (filters?.status && filters.status !== 'ALL') {
    filteredMock = filteredMock.filter((i) => i.status === filters.status);
  }
  if (filters?.severity && filters.severity !== 'ALL') {
    filteredMock = filteredMock.filter((i) => i.severity === filters.severity);
  }
  if (filters?.type && filters.type !== 'ALL') {
    filteredMock = filteredMock.filter((i) => i.incidentType === filters.type);
  }

  return {
    incidents: filteredMock,
    isLive: false,
    error: result.error,
  };
}

/**
 * Priority 2: Incident Details
 */
export async function getIncidentById(
  id: string
): Promise<{ incident: IncidentReport | null; isLive: boolean; error?: string }> {
  const result = await request<any>(`/emergencies/${id}`);

  if (!result.error && result.data) {
    const raw = result.data;
    const incident: IncidentReport = {
      id: raw.id,
      clientSubmissionId: raw.clientSubmissionId,
      incidentType: raw.incidentType || raw.type || 'OTHER',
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

  const mock = MOCK_INCIDENTS.find((i) => i.id === id) || null;
  return { incident: mock, isLive: false, error: result.error };
}

/**
 * Priority 2: Incident Status Update (Role-Protected)
 */
export async function updateIncidentStatus(
  id: string,
  status: IncidentStatus,
  reason?: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  const result = await request<any>(`/emergencies/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason: reason || 'Status updated via government dashboard' }),
  });

  if (result.error) {
    return { success: false, error: result.error };
  }
  return { success: true, data: result.data };
}

/**
 * Priority 6: Incident Status History (Audit Trail)
 */
export async function getIncidentHistory(
  id: string
): Promise<{ history: IncidentStatusHistory[]; isLive: boolean; error?: string }> {
  const result = await request<any[]>(`/emergencies/${id}/history`);

  if (!result.error && Array.isArray(result.data)) {
    return { history: result.data, isLive: true };
  }

  return {
    history: MOCK_HISTORY.filter((h) => h.incidentId === id),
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
  const result = await request<{ items: any[]; total?: number }>(
    `/weather/alerts`
  );

  if (!result.error && result.data?.items) {
    const alerts: WeatherAlert[] = result.data.items.map((raw: any) => ({
      id: raw.id,
      source: raw.source,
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
    return { alerts, isLive: true };
  }

  return { alerts: MOCK_WEATHER_ALERTS, isLive: false, error: result.error };
}

/**
 * Priority 5: Road Closures
 */
export async function getRoadClosures(): Promise<{
  closures: RoadClosure[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<any[]>(`/road-closures`);

  if (!result.error && Array.isArray(result.data)) {
    const closures: RoadClosure[] = result.data.map((raw: any) => ({
      id: raw.id,
      locationDescription: raw.locationDescription || 'Road segment blocked',
      latitude: Number(raw.latitude),
      longitude: Number(raw.longitude),
      radiusMeters: Number(raw.radiusMeters || 100),
      status: raw.status || 'CONFIRMED',
      reportedAt: raw.reportedAt || raw.createdAt,
      clearedAt: raw.clearedAt,
    }));
    return { closures, isLive: true };
  }

  return { closures: MOCK_ROAD_CLOSURES, isLive: false, error: result.error };
}

/**
 * Priority 4: Rescue Teams
 */
export async function getRescueTeams(): Promise<{
  teams: RescueTeam[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<any[]>(`/rescue-teams`);

  if (!result.error && Array.isArray(result.data)) {
    return { teams: result.data, isLive: true };
  }

  return { teams: MOCK_RESCUE_TEAMS, isLive: false, error: result.error };
}

/**
 * Priority 4: Rescue Assignments
 */
export async function getRescueAssignments(): Promise<{
  assignments: RescueAssignment[];
  isLive: boolean;
  error?: string;
}> {
  const result = await request<any[]>(`/rescue-assignments`);

  if (!result.error && Array.isArray(result.data)) {
    return { assignments: result.data, isLive: true };
  }

  return { assignments: MOCK_RESCUE_ASSIGNMENTS, isLive: false, error: result.error };
}

/**
 * Priority 4: Create Rescue Assignment
 */
export async function createRescueAssignment(
  incidentId: string,
  teamId: string,
  notes?: string
): Promise<{ success: boolean; data?: any; error?: string }> {
  const result = await request<any>(`/rescue-assignments`, {
    method: 'POST',
    body: JSON.stringify({ incidentId, teamId, notes }),
  });

  if (result.error) {
    return { success: false, error: result.error };
  }
  return { success: true, data: result.data };
}

/**
 * Authentication Helper (Operator or Admin login)
 */
export async function loginAsRole(
  role: 'OPERATOR' | 'ADMIN' | 'CITIZEN' = 'OPERATOR'
): Promise<{ session: AuthSession | null; error?: string }> {
  const userMap: Record<string, string> = {
    OPERATOR: '00000000-0000-0000-0000-000000000002',
    ADMIN: '00000000-0000-0000-0000-000000000001',
    CITIZEN: '00000000-0000-0000-0000-000000000004',
  };

  const userId = userMap[role];
  const result = await request<{ token: string; user: any }>(`/auth/token`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });

  if (!result.error && result.data?.token) {
    const session: AuthSession = {
      token: result.data.token,
      user: {
        id: result.data.user.id,
        displayName: result.data.user.displayName,
        role: result.data.user.role,
      },
    };
    setCurrentSession(session);
    return { session };
  }

  // Local simulated fallback session for offline demo
  const fallbackSession: AuthSession = {
    token: 'simulated-demo-operator-token',
    user: {
      id: userId,
      displayName: `Demo ${role}`,
      role: role as any,
    },
  };
  setCurrentSession(fallbackSession);
  return { session: fallbackSession, error: result.error };
}
