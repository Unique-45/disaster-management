import { createHash, randomUUID } from 'node:crypto';
import { Prisma, type PrismaClient } from '@prisma/client';
import { activeAssignments, exerciseJurisdiction } from './jurisdiction.service.js';
import { alertsForLocation } from '../routes/disasterAlerts.routes.js';
import { HttpRoutingClient } from '../integrations/routing/httpRoutingClient.js';
import { RoutingMalformedResponseError, RoutingTimeoutError } from '../integrations/routing/routingClient.interface.js';
import {
  currentModel4Approval, point, type AssignedRouteInput, type AssignedRouteResult, type Model4Approval
} from '../integrations/routing/assignedRouteContract.js';
import type { AuthUser } from '../types/auth.types.js';
import { AppError, ConflictError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const MAX_FIX_AGE = 120_000;
const inFlight = new Set<string>();
const newestFirst = { order: 'desc' } as const;

function assignedIncident(db: PrismaClient | Prisma.TransactionClient, assignmentId: string, user: AuthUser) {
  if (user.role !== 'RESPONDER' || !user.rescueTeamId || !user.sessionId) throw new NotFoundError();
  return db.rescueAssignment.findFirst({
    where: {
      id: assignmentId, rescueTeamId: user.rescueTeamId,
      status: { in: [...activeAssignments] },
      rescueTeam: { isActive: true, members: { some: {
        id: user.id, isActive: true, role: 'RESPONDER', accountLifecycleState: null,
        sessions: { some: { id: user.sessionId, role: 'RESPONDER', revokedAt: null, expiresAt: { gt: new Date() } } }
      } } },
      incident: { verificationStatus: 'VERIFIED', status: { in: ['VERIFIED', 'ASSIGNED', 'IN_PROGRESS'] } }
    },
    select: {
      incident: { select: { id: true, latitude: true, longitude: true, locationSource: true } }
    }
  });
}

export async function assignedRouteHistory(db: PrismaClient, assignmentId: string, user: AuthUser) {
  return db.$transaction(async tx => {
    if (!await assignedIncident(tx, assignmentId, user)) throw new NotFoundError();
    const items = await tx.assignedRouteRecommendation.findMany({
      where: { assignmentId }, orderBy: newestFirst, take: 20,
      select: { id: true, previousRouteId: true, calculatedAt: true, validUntil: true, evidence: true }
    });
    return { items };
  });
}

function allowedPolicy(
  route: Exclude<AssignedRouteResult, { status: 'UNCHANGED' }>, approval: Model4Approval | undefined, exercise: boolean
) {
  if (route.dataMode === 'SIMULATED') return exercise && !route.approval;
  const returned = route.approval;
  return !!approval && !!returned && route.policySha256 === approval.policySha256 &&
    Date.parse(approval.validUntil) > Date.now() &&
    Date.parse(route.provenance.validUntil) <= Date.parse(approval.validUntil) &&
    returned.graphSha256 === approval.graphSha256 && returned.policySha256 === approval.policySha256 &&
    returned.ownerDecisionRef === approval.ownerDecisionRef &&
    returned.independentValidationRef === approval.independentValidationRef &&
    returned.safetyReviewRef === approval.safetyReviewRef &&
    Date.parse(returned.validFrom) === Date.parse(approval.validFrom) &&
    Date.parse(returned.validUntil) === Date.parse(approval.validUntil);
}

export async function recommendAssignedRoute(
  db: PrismaClient, assignmentId: string, user: AuthUser, input: AssignedRouteInput
) {
  const position = input.position;
  const assertCurrentFix = () => {
    const age = Date.now() - Date.parse(position.capturedAt);
    if (age < -15_000 || age >= MAX_FIX_AGE) throw new ValidationError('Obtain a current device position and try again.');
  };

  const assignment = await assignedIncident(db, assignmentId, user);
  if (!assignment) throw new NotFoundError();
  assertCurrentFix();
  const incident = assignment.incident;
  const destination = point.safeParse({ latitude: incident.latitude, longitude: incident.longitude });
  if (!destination.success || !(incident.locationSource === 'GPS' || incident.locationSource === 'USER_PIN')) {
    throw new ConflictError('The assigned incident has no established route destination.');
  }

  const { RESQ_ASSIGNED_ROUTING_ORIGIN: url, RESQ_ASSIGNED_ROUTING_GRAPH_SHA256: digest, RESQ_AI_SHARED_KEY: key } = process.env;
  const timeout = Number(process.env.ROUTING_TIMEOUT_MS ?? 5000);
  let endpoint: URL | undefined;
  try { endpoint = url ? new URL(url) : undefined; } catch { /* Configuration is unavailable. */ }
  if (!endpoint || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
      !(endpoint.protocol === 'https:' ||
        (endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname))) ||
      !key || key.length < 32 || !digest || !/^[a-f0-9]{64}$/.test(digest) ||
      !Number.isInteger(timeout) || timeout < 100 || timeout > 8000) {
    throw new ServiceUnavailableError('Approved road and closure information is unavailable.');
  }
  if (inFlight.has(user.id) || inFlight.size >= 32) {
    throw new AppError(429, 'ROUTING_BUSY', 'A route check is already in progress. Try again shortly.');
  }
  inFlight.add(user.id);
  try {
    const demo = exerciseJurisdiction();
    const exercise = demo && process.env.RESQ_ASSIGNED_ROUTING_EXERCISE_RL === 'true';
    const approval = currentModel4Approval(digest);
    const canRequestPolicy = exercise || !!approval;
    const contextNow = new Date();
    const [areaAlerts, latest] = await Promise.all([
      alertsForLocation(db, destination.data, demo, contextNow).then(alerts => ({
        status: 'AVAILABLE' as const,
        items: alerts.filter(alert => alert.status === 'PUBLISHED').slice(0, 8).map(alert => ({
          id: alert.id, revision: alert.revision, title: alert.title, area: alert.area, severity: alert.severity,
          source: alert.source, expiresAt: alert.expiresAt.toISOString(), updatedAt: alert.updatedAt.toISOString()
        }))
      }), () => ({ status: 'UNAVAILABLE' as const, items: [] })),
      db.assignedRouteRecommendation.findFirst({ where: { assignmentId }, orderBy: newestFirst })
    ]);
    const contextRevision = createHash('sha256').update(JSON.stringify({ areaAlerts, approval, exercise })).digest('hex');
    const previousRevision = latest?.contextRevision === contextRevision && latest.revision === input.previousRevision &&
      latest.validUntil > contextNow ? latest.revision : undefined;

    const client = new HttpRoutingClient({ baseUrl: endpoint.toString(), approvedGraphSha256: digest,
      timeoutMs: canRequestPolicy ? Math.max(100, Math.floor(timeout / 2)) : timeout, privateKey: key });
    const origin = { latitude: position.latitude, longitude: position.longitude };
    const points = { start: origin, destination: destination.data };
    let route: AssignedRouteResult;
    try {
      try {
        route = await client.calculateAssignedRoute({ ...points, algorithm: canRequestPolicy ? 'RL' : 'A_STAR', previousRevision });
        if (route.status !== 'UNCHANGED' && route.algorithm === 'RL' && !allowedPolicy(route, approval, exercise)) {
          throw new RoutingMalformedResponseError();
        }
      } catch (error) {
        if (!canRequestPolicy || !(error instanceof RoutingMalformedResponseError || error instanceof RoutingTimeoutError)) throw error;
        route = await client.calculateAssignedRoute({ ...points, algorithm: 'A_STAR' });
        if (route.status !== 'UNCHANGED') route.fallbackReason = 'POLICY_INFERENCE_FAILED';
      }
    } catch {
      throw new ServiceUnavailableError('Approved routing data or service is unavailable.');
    }

    return await db.$transaction(async tx => {
      // Share the incident lock used by assignment and verified-destination updates.
      await tx.$queryRaw`SELECT id FROM incident_reports WHERE id = ${incident.id} FOR UPDATE`;
      const current = await assignedIncident(tx, assignmentId, user);
      if (!current) throw new NotFoundError();
      if (current.incident.id !== incident.id || current.incident.latitude !== incident.latitude ||
          current.incident.longitude !== incident.longitude || current.incident.locationSource !== incident.locationSource) {
        throw new ConflictError('The assigned destination changed. Request a new route.');
      }
      assertCurrentFix();
      const prior = await tx.assignedRouteRecommendation.findFirst({ where: { assignmentId }, orderBy: newestFirst });
      if (route.status === 'UNCHANGED') {
        if (prior?.id !== latest?.id || !prior || prior.validUntil <= new Date()) {
          throw new ConflictError('Route evidence changed. Request a new route.');
        }
        return route;
      }
      if (route.dataMode === 'SIMULATED' && !demo) {
        throw new ServiceUnavailableError('Approved road and closure information is unavailable.');
      }
      const validUntil = new Date(Math.min(Date.parse(route.provenance.validUntil),
        ...areaAlerts.items.map(alert => Date.parse(alert.expiresAt))));
      if (validUntil <= new Date() || (route.algorithm === 'RL' && !allowedPolicy(route, approval, exercise))) {
        throw new ServiceUnavailableError('Approved route evidence expired. Request a new route.');
      }
      // Gate the reuse on the effective outcome as well as provider and alert revisions.
      const {
        status, algorithm, fallbackReason, modelVersion = null, policyVersion = null, policySha256 = null, approval: applied
      } = route;
      const duplicate = prior?.revision === route.revision && prior.contextRevision === contextRevision &&
        (prior.evidence as Prisma.JsonObject)?.fallbackReason === fallbackReason;
      const routeId = duplicate ? prior.id : randomUUID();
      const dataMode = demo ? 'EXERCISE' : 'APPROVED_PROVIDER';
      if (!duplicate) {
        await tx.assignedRouteRecommendation.create({ data: {
          id: routeId, assignmentId, actorId: user.id, previousRouteId: prior?.id,
          revision: route.revision, contextRevision, calculatedAt: new Date(route.calculatedAt), validUntil,
          evidence: {
            status, algorithm, dataMode, fallbackReason, modelVersion, policyVersion, policySha256,
            pathFingerprint: status === 'ROUTE_FOUND' ? route.pathFingerprint : null,
            alternatives: route.alternatives.map(option => ({
              distanceMeters: option.distanceMeters, estimatedDurationSeconds: option.estimatedDurationSeconds
            })),
            approval: applied ?? null,
            distanceMeters: route.distanceMeters,
            estimatedDurationSeconds: status === 'ROUTE_FOUND' ? route.estimatedDurationSeconds : null,
            unavailableReason: status === 'NO_ROUTE_FOUND' ? route.reason : null,
            provenance: route.provenance,
            conditions: route.conditions.map(({ coordinate, ...condition }) => condition),
            areaAlerts, originSource: 'RESPONDER_DEVICE_REPORTED', originCapturedAt: position.capturedAt,
            originAccuracyMeters: position.accuracyMeters, destinationSource: current.incident.locationSource
          }
        } });
      }
      await tx.incidentLocationAccess.create({ data: {
        id: duplicate ? randomUUID() : routeId, actorId: user.id, incidentId: incident.id
      } });
      return { ...route, routeId, dataMode, areaAlerts,
        provenance: { ...route.provenance, validUntil: validUntil.toISOString() },
        origin: { ...position, source: 'RESPONDER_DEVICE_REPORTED' },
        destination: { ...destination.data, source: current.incident.locationSource } };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  } finally {
    inFlight.delete(user.id);
  }
}
