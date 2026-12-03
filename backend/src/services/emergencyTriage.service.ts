import { assessModelSos } from '../integrations/facultyModel.js';
import { HttpRoutingClient } from '../integrations/routing/httpRoutingClient.js';
import { RoutingService } from './routing.service.js';
import { activeAssignments, exerciseJurisdiction } from './jurisdiction.service.js';
import { queueNotice } from './communication.service.js';
import type { IncidentReport, Prisma, PrismaClient, SeverityLevel } from '@prisma/client';

export const TRIAGE_VERSION = 'incident-rules-v1';

export function assessEmergency(incident: Pick<IncidentReport, 'severity' | 'incidentType' | 'locationSource' | 'latitude'>) {
  const factors = ['Emergency report requires authorized review'];
  let priority: SeverityLevel = 'HIGH';
  if (incident.severity === 'CRITICAL') {
    priority = 'CRITICAL';
    factors.push('Citizen marked the emergency critical');
  } else if (incident.severity === 'HIGH') {
    factors.push('Citizen marked the emergency high severity');
  } else {
    factors.push('High initial priority retained under uncertainty');
  }
  if (incident.incidentType !== 'OTHER') factors.push(`Reported category: ${incident.incidentType}`);
  if (incident.latitude === null) factors.push('Location unavailable');
  else if (incident.locationSource !== 'GPS') factors.push('Current GPS provenance is unavailable');
  return { priority, factors };
}

export async function enqueueEmergencyTriage(tx: Prisma.TransactionClient, incident: IncidentReport) {
  const quickSos = incident.reportKind === 'QUICK_SOS';
  const eligibleStandard = process.env.EMERGENCY_TRIAGE_ENABLED === 'true' &&
    ['HIGH', 'CRITICAL'].includes(incident.severity);
  if (!quickSos && !eligibleStandard) return;
  await tx.emergencyTriage.create({
    data: {
      incidentId: incident.id,
      engineVersion: TRIAGE_VERSION,
      priority: incident.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH'
    }
  });
}

export const model3ExerciseEnabled = () => exerciseJurisdiction() && process.env.RESQ_PHASE5_MODEL3 === 'true';
const freshnessMs = 15 * 60_000;
const teamRoutingGraph = () => process.env.RESQ_ASSIGNED_ROUTING_GRAPH_SHA256 ?? process.env.ROUTING_APPROVED_GRAPH_SHA256;
const teamRoutingOrigin = () => process.env.RESQ_ASSIGNED_ROUTING_ORIGIN ?? process.env.ROUTING_SERVICE_URL;

export function triageHazardTerms(description: string) {
  return [...new Set(description.slice(0, 2000).toLowerCase()
    .match(/\b(?:trapped|not breathing|unconscious|bleeding|drowning|collapsed|child)\b/g) ?? [])].join(' ');
}

function estimateTeamTravel(db: PrismaClient, input: Parameters<RoutingService['calculateRoute']>[0]) {
  const { RESQ_ASSIGNED_ROUTING_ORIGIN: baseUrl, RESQ_AI_SHARED_KEY: privateKey,
    RESQ_ASSIGNED_ROUTING_GRAPH_SHA256: approvedGraphSha256 } = process.env;
  if (baseUrl && privateKey && approvedGraphSha256) {
    return new HttpRoutingClient({ baseUrl, privateKey, approvedGraphSha256 }).calculateRoute(input);
  }
  return new RoutingService(undefined, db).calculateRoute(input);
}

export async function processEmergencyTriage(db: PrismaClient, now = new Date(), infer = assessModelSos,
  route = (input: Parameters<RoutingService['calculateRoute']>[0]) => estimateTeamTravel(db, input)) {
  const jobs = await db.emergencyTriage.findMany({
    where: { assessedAt: null, incident: { status: { notIn: ['RESOLVED', 'REJECTED', 'DUPLICATE'] } }, OR: [{ runs: { none: {} } },
      { runs: { none: { createdAt: { gt: new Date(now.getTime() - 30_000) } } } }] },
    orderBy: [{ queuedAt: 'asc' }, { incidentId: 'asc' }], take: 50,
    select: {
      incidentId: true, priority: true,
      runs: { orderBy: { attempt: 'desc' }, take: 1, select: { attempt: true, createdAt: true } },
      incident: { select: { severity: true, incidentType: true, latitude: true, longitude: true,
        locationSource: true, locationCapturedAt: true, description: true, receivedAt: true, jurisdictionKey: true, reporterId: true } }
    }
  });
  for (const { incidentId, incident, priority, runs } of jobs) {
    const previous = runs[0];
    const attempt = (previous?.attempt ?? 0) + 1;
    if (previous && now.getTime() - previous.createdAt.getTime() < 15_000 * previous.attempt) continue;
    const initialPriority = priority === 'CRITICAL' ? 'CRITICAL' : 'HIGH';
    const baseline = assessEmergency(incident);
    let result: Awaited<ReturnType<typeof infer>> | undefined;
    let state = 'BASELINE';
    let candidateProvenance: { teamId: string; readinessAt: string; graphSha256: string; closureSnapshotId: string; validUntil: string }[] = [];
    if (model3ExerciseEnabled()) {
      try {
        const teams = [];
        const { latitude, longitude, jurisdictionKey } = incident;
        const approvedGraph = teamRoutingGraph();
        const currentPosition = latitude !== null && longitude !== null &&
            incident.locationSource && ['GPS', 'USER_PIN'].includes(incident.locationSource) &&
            incident.locationCapturedAt && now.getTime() - incident.locationCapturedAt.getTime() >= 0 &&
            now.getTime() - incident.locationCapturedAt.getTime() < freshnessMs
          ? { latitude, longitude } : null;
        if (currentPosition && jurisdictionKey &&
            /^[a-f0-9]{64}$/.test(approvedGraph ?? '') && teamRoutingOrigin()) {
          const current = await db.rescueTeamReadiness.findMany({
            where: { available: true, capacity: { gt: 0 }, reportedAt: { gt: new Date(now.getTime() - freshnessMs), lte: now },
              team: { isActive: true, jurisdictionKey } },
            include: { team: { select: { assignments: { where: { status: { in: [...activeAssignments] } }, select: { id: true } } } } },
            orderBy: { teamId: 'asc' }, take: 9
          });
          // Avoid making a recommendation from an incomplete candidate set.
          if (current.length <= 8) for (const team of current) {
            const capacity = team.capacity - team.team.assignments.length;
            if (capacity <= 0 || !Array.isArray(team.capabilities) || !team.capabilities.includes(incident.incidentType)) continue;
            try {
              const estimate = await route({ start: { latitude: team.latitude, longitude: team.longitude },
                destination: currentPosition, algorithm: 'A_STAR' });
              const provenance = estimate.provenance;
              if (estimate.status !== 'ROUTE_FOUND' || !estimate.estimatedDurationSeconds || !provenance ||
                  provenance.graphSha256 !== approvedGraph || !(Date.parse(provenance.validUntil) > now.getTime())) continue;
              teams.push({ teamId: team.teamId, jurisdiction: jurisdictionKey, specializations: team.capabilities,
                available: true, remainingCapacity: capacity, asOf: team.reportedAt.toISOString(),
                latitude: team.latitude, longitude: team.longitude, feasibleRouteSeconds: estimate.estimatedDurationSeconds });
              candidateProvenance.push({ teamId: team.teamId, readinessAt: team.reportedAt.toISOString(),
                graphSha256: provenance.graphSha256, closureSnapshotId: provenance.closureSnapshotId, validUntil: provenance.validUntil });
            } catch { /* No feasible route evidence was returned for this candidate. */ }
          }
        }
        result = await infer({ incidentId, initialPriority, category: incident.incidentType,
          details: triageHazardTerms(incident.description), incidentTime: incident.receivedAt.toISOString(), asOf: now.toISOString(),
          jurisdiction: jurisdictionKey ?? 'unavailable',
          latitude: currentPosition?.latitude ?? null, longitude: currentPosition?.longitude ?? null, teams });
        const byId = new Map(teams.map(team => [team.teamId, team.feasibleRouteSeconds]));
        if (result.candidates.some(team => byId.get(team.teamId) !== team.etaSeconds) ||
            new Set(result.candidates.map(team => team.teamId)).size !== result.candidates.length) {
          throw new Error('The model returned an ineligible candidate.');
        }
        state = 'SIMULATED_ADVISORY';
      } catch {
        result = undefined;
        candidateProvenance = [];
        state = attempt < 3 ? 'RETRY_PENDING' : 'BASELINE_MODEL_UNAVAILABLE';
      }
    }
    await db.$transaction(async tx => {
      // Use the incident lock shared by lifecycle mutations before applying advisory output.
      const [current] = await tx.$queryRaw<{ status: string }[]>`
        SELECT status FROM incident_reports WHERE id = ${incidentId} FOR UPDATE
      `;
      if (!current || ['RESOLVED', 'REJECTED', 'DUPLICATE'].includes(current.status)) return;
      await tx.$queryRaw`SELECT incidentId FROM emergency_triage WHERE incidentId = ${incidentId} FOR UPDATE`;
      const exists = await tx.emergencyTriageRun.findUnique({ where: { incidentId_attempt: { incidentId, attempt } } });
      const row = await tx.emergencyTriage.findUnique({ where: { incidentId } });
      if (!row || row.assessedAt || exists) return;
      const engineVersion = result?.version ?? TRIAGE_VERSION;
      const factors = result ? [...baseline.factors, ...result.reasons] :
        state === 'BASELINE_MODEL_UNAVAILABLE' ? [...baseline.factors, 'Model advisory unavailable after retries'] : baseline.factors;
      const suggested = result?.priority ?? baseline.priority;
      await tx.emergencyTriageRun.create({ data: { incidentId, attempt, state, engineVersion, createdAt: now,
        result: { initialPriority, priority: suggested, factors, candidates: result?.candidates ?? [], candidateProvenance } } });
      if (state === 'RETRY_PENDING') return;
      await tx.emergencyTriage.update({ where: { incidentId }, data: { priority: suggested, factors, assessedAt: now, engineVersion } });
      if (suggested !== priority) {
        const kind = 'SOS_PRIORITY_' + suggested;
        await queueNotice(tx, incidentId + '/' + attempt, kind, { admin: true }, 3, undefined, incidentId);
        if (incident.reporterId) {
          await queueNotice(tx, incidentId + '/' + attempt, kind, { owner: incident.reporterId }, 2, undefined, incidentId);
        }
        const assignments = await tx.rescueAssignment.findMany({
          where: { incidentId, status: { in: [...activeAssignments] } }, select: { id: true }
        });
        for (const assignment of assignments) {
          await queueNotice(tx, incidentId + '/' + attempt, kind, { assignment: assignment.id }, 2, undefined, incidentId);
        }
      }
    });
  }
}

// Responders see only the latest still-current recommendation for their assigned team.
export async function readAssignedTeamAdvisory(db: PrismaClient, incidentId: string, teamId: string, now: Date) {
  const approvedGraph = teamRoutingGraph();
  if (!approvedGraph || !/^[a-f0-9]{64}$/.test(approvedGraph) || !teamRoutingOrigin()) return null;
  const [run, readiness] = await Promise.all([
    db.emergencyTriageRun.findFirst({ where: { incidentId, createdAt: { lte: now } },
      orderBy: { attempt: 'desc' }, select: { createdAt: true, result: true, state: true } }),
    db.rescueTeamReadiness.findFirst({ where: { teamId, available: true,
      reportedAt: { gt: new Date(now.getTime() - freshnessMs), lte: now },
      team: { isActive: true, assignments: { some: { incidentId, status: { in: [...activeAssignments] } } } } },
      select: { reportedAt: true, team: { select: { jurisdictionKey: true } } } })
  ]);
  if (run?.state !== 'SIMULATED_ADVISORY' || !readiness?.team.jurisdictionKey || !run.result || typeof run.result !== 'object' || Array.isArray(run.result)) return null;
  if (!await db.incidentReport.count({
    where: { id: incidentId, jurisdictionKey: readiness.team.jurisdictionKey,
      status: { notIn: ['RESOLVED', 'REJECTED', 'DUPLICATE'] },
      rescueAssignments: { some: { rescueTeamId: teamId, status: { in: [...activeAssignments] } } } }
  })) return null;
  const { candidates, candidateProvenance } = run.result;
  if (!Array.isArray(candidates) || !Array.isArray(candidateProvenance)) return null;
  const ownCandidate = candidates.find(item => item && typeof item === 'object' && !Array.isArray(item) && item.teamId === teamId);
  const ownEvidence = candidateProvenance.find(item => item && typeof item === 'object' && !Array.isArray(item) && item.teamId === teamId);
  if (!ownCandidate || typeof ownCandidate !== 'object' || Array.isArray(ownCandidate) || typeof ownCandidate.etaSeconds !== 'number' ||
      !ownEvidence || typeof ownEvidence !== 'object' || Array.isArray(ownEvidence) ||
      ownEvidence.readinessAt !== readiness.reportedAt.toISOString() || ownEvidence.graphSha256 !== approvedGraph ||
      typeof ownEvidence.validUntil !== 'string' || !(Date.parse(ownEvidence.validUntil) > now.getTime())) return null;
  return {
    mode: 'SIMULATED' as const, assessedAt: run.createdAt, validUntil: ownEvidence.validUntil, etaSeconds: ownCandidate.etaSeconds,
    reasons: Array.isArray(ownCandidate.reasons) ? ownCandidate.reasons.filter(reason => typeof reason === 'string') : []
  };
}
