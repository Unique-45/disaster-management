// Canonical types strictly adhering to docs/STATUS_LIFECYCLE.md and docs/API.md

export type IncidentType =
  | 'FLOOD'
  | 'FIRE'
  | 'EARTHQUAKE'
  | 'LANDSLIDE'
  | 'ROAD_BLOCKAGE'
  | 'MEDICAL'
  | 'BUILDING_COLLAPSE'
  | 'SEVERE_WEATHER'
  | 'OTHER';

export type SeverityLevel =
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH'
  | 'CRITICAL'
  | 'UNKNOWN';

export type IncidentStatus =
  | 'RECEIVED'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED'
  | 'DUPLICATE';

export type VerificationStatus =
  | 'UNVERIFIED'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'DISPUTED'
  | 'REJECTED'
  | 'UNKNOWN';

export type FreshnessState =
  | 'CURRENT'
  | 'CACHED'
  | 'STALE'
  | 'EXPIRED'
  | 'UNKNOWN';

export type UserRole =
  | 'CITIZEN'
  | 'VOLUNTEER'
  | 'RESPONDER'
  | 'OPERATOR'
  | 'DISPATCHER'
  | 'ADMIN';

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
  source?: string;
  capturedAt?: string;
}

export interface IncidentReport {
  id: string;
  clientSubmissionId?: string;
  incidentType: IncidentType;
  reportKind?: 'STANDARD' | 'QUICK_SOS';
  description: string;
  latitude: number | null;
  longitude: number | null;
  severity: SeverityLevel;
  status: IncidentStatus;
  verificationStatus: VerificationStatus;
  createdAt: string;
  receivedAt?: string;
  locationCapturedAt?: string | null;
  locationSource?: string | null;
  photoReference?: string | null;
  reporter?: {
    id: string;
    displayName?: string;
    role?: string;
  } | null;
  // Computed / UI metadata
  freshness?: FreshnessState;
  assignedTeamId?: string | null;
  assignedTeamName?: string | null;
}

export interface IncidentStatusHistory {
  id: string;
  incidentId: string;
  previousStatus: IncidentStatus | null;
  newStatus: IncidentStatus;
  changedByUserId?: string | null;
  changedByUser?: {
    id: string;
    displayName?: string | null;
    role: string;
  } | null;
  reason?: string | null;
  requestId?: string | null;
  createdAt: string;
}

export interface WeatherAlert {
  id: string;
  source: string;
  sourceAlertId: string;
  alertType: string;
  severity: string;
  headline?: string | null;
  description?: string | null;
  instructions?: string | null;
  areaDescription?: string | null;
  coverage?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  issuedAt: string;
  expiresAt: string;
  status: string;
  fetchedAt?: string;
}

export interface RoadClosure {
  id: string;
  locationDescription: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  status: 'REPORTED' | 'CONFIRMED' | 'CLEARED';
  reportedAt: string;
  clearedAt?: string | null;
}

export interface RescueTeam {
  id: string;
  name: string;
  teamType: 'MEDICAL' | 'FIRE' | 'EVACUATION' | 'GENERAL' | 'HAZMAT';
  status: 'AVAILABLE' | 'DISPATCHED' | 'RESTING' | 'OFFLINE' | 'BUSY' | 'OFF_DUTY';
  availabilityStatus?: 'AVAILABLE' | 'BUSY' | 'OFF_DUTY';
  contactInfo?: string | null;
  baseLocation?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationUpdatedAt?: string | null;
}

export interface LiveCitizenLocation {
  userId: string;
  displayName?: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  capturedAt: string;
  expiresAt?: string;
}

export interface LiveRescueTeamLocation {
  teamId: string;
  teamName: string;
  teamType: string;
  availability: 'AVAILABLE' | 'BUSY' | 'OFF_DUTY';
  latitude: number | null;
  longitude: number | null;
  accuracyMeters?: number | null;
  locationUpdatedAt?: string | null;
}

export interface LiveLocationsResponse {
  rescueTeams: LiveRescueTeamLocation[];
  citizens: LiveCitizenLocation[];
}

export interface RescueAssignment {
  id: string;
  incidentId: string;
  teamId: string;
  status:
    | 'ASSIGNED'
    | 'ACKNOWLEDGED'
    | 'EN_ROUTE'
    | 'ON_SCENE'
    | 'COMPLETED'
    | 'CANCELLED'
    | 'UNABLE_TO_RESPOND';
  assignedAt: string;
  acknowledgedAt?: string | null;
  completedAt?: string | null;
  notes?: string | null;
  incident?: IncidentReport;
  team?: RescueTeam;
}

export interface AuthSession {
  token: string;
  user: {
    id: string;
    displayName: string;
    role: UserRole;
  };
}
