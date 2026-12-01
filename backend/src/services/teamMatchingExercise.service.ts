import { IncidentType, RescueTeamType, SeverityLevel } from '@prisma/client';
import { z } from 'zod';

const key = z.string().regex(/^exercise-[a-z0-9-]{1,48}$/);
const fixtureTime = z.string().datetime({ offset: true });
export const teamMatchingInput = z.object({
  synthetic: z.literal(true),
  incidents: z.array(z.object({
    id: key, jurisdiction: key, category: z.nativeEnum(IncidentType), reviewedUrgency: z.nativeEnum(SeverityLevel),
    waitingSince: fixtureTime, requiredCapacity: z.number().int().min(1).max(500)
  }).strict()).min(1).max(25),
  teams: z.array(z.object({
    id: key, jurisdiction: key, teamType: z.nativeEnum(RescueTeamType), updatedAt: fixtureTime.nullable(),
    available: z.boolean().nullable(), totalCapacity: z.number().int().nonnegative().nullable(),
    activeLoad: z.number().int().nonnegative().nullable()
  }).strict()).max(50),
  routes: z.array(z.object({
    incidentId: key, teamId: key, feasible: z.boolean(), generatedAt: fixtureTime,
    etaMinutes: z.number().positive(), distanceKm: z.number().nonnegative()
  }).strict()).max(1250)
}).strict();

const capabilities: Record<IncidentType, RescueTeamType[]> = {
  FLOOD: ['EVACUATION', 'GENERAL_RELIEF'],
  FIRE: ['FIRE_RESCUE'],
  MEDICAL: ['MEDICAL'],
  EARTHQUAKE: ['EVACUATION', 'GENERAL_RELIEF'],
  LANDSLIDE: ['EVACUATION', 'GENERAL_RELIEF'],
  ROAD_BLOCKAGE: ['LOGISTICS'],
  OTHER: ['GENERAL_RELIEF']
};
const urgency = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'];

export function rankExerciseTeams(input: z.infer<typeof teamMatchingInput>, now = new Date()) {
  const fresh = (stamp: string | null) => stamp !== null && Date.parse(stamp) <= now.getTime() &&
    now.getTime() - Date.parse(stamp) < 15 * 60_000;
  const routes = new Map(input.routes.map(route => [JSON.stringify([route.incidentId, route.teamId]), route]));
  if (routes.size !== input.routes.length ||
      new Set(input.teams.map(team => team.id)).size !== input.teams.length ||
      new Set(input.incidents.map(incident => incident.id)).size !== input.incidents.length) return null;
  const incidents = [...input.incidents].sort((a, b) =>
    urgency.indexOf(a.reviewedUrgency) - urgency.indexOf(b.reviewedUrgency) ||
    Date.parse(a.waitingSince) - Date.parse(b.waitingSince) || a.id.localeCompare(b.id)
  );
  const projectedLoads = new Map(input.teams.map(team => [team.id, team.activeLoad]));
  const items = incidents.map(incident => {
    const excluded: { teamId: string; reason: string }[] = [];
    const candidates = input.teams.flatMap(team => {
      const route = routes.get(JSON.stringify([incident.id, team.id]));
      const load = projectedLoads.get(team.id);
      let reason = '';
      if (incident.reviewedUrgency === 'UNKNOWN' || Date.parse(incident.waitingSince) > now.getTime()) reason = 'INCIDENT_REVIEW_INCOMPLETE';
      else if (team.jurisdiction !== incident.jurisdiction) reason = 'OUT_OF_JURISDICTION';
      else if (!capabilities[incident.category].includes(team.teamType)) reason = 'UNSUITABLE_CAPABILITY';
      else if (team.available !== true || !fresh(team.updatedAt)) reason = 'AVAILABILITY_UNCONFIRMED';
      else if (team.totalCapacity === null || load == null || team.totalCapacity - load < incident.requiredCapacity) reason = 'INSUFFICIENT_CONFIRMED_CAPACITY';
      else if (!route || !fresh(route.generatedAt)) reason = 'ROUTE_EVIDENCE_MISSING';
      else if (!route.feasible) reason = 'INFEASIBLE_ROUTE';
      if (reason || !route) {
        excluded.push({ teamId: team.id, reason });
        return [];
      }
      return [{ teamId: team.id, etaMinutes: route.etaMinutes, distanceKm: route.distanceKm }];
    }).sort((a, b) => a.etaMinutes - b.etaMinutes || a.distanceKm - b.distanceKm || a.teamId.localeCompare(b.teamId));
    const candidate = candidates[0] ?? null;
    if (candidate) projectedLoads.set(candidate.teamId, (projectedLoads.get(candidate.teamId) ?? 0) + incident.requiredCapacity);
    return { incidentId: incident.id, urgency: incident.reviewedUrgency, candidate, candidates, excluded };
  });
  return { synthetic: true, ruleVersion: 'exercise-team-matching-v1', assessedAt: now.toISOString(), items,
    interpretation: 'Synthetic comparison only. Capacity is allocated within this exercise. No assignments or dispatch are recorded.' };
}
