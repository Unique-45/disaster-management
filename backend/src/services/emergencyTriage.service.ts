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
  if (process.env.EMERGENCY_TRIAGE_ENABLED !== 'true' ||
      (incident.reportKind !== 'QUICK_SOS' && !['HIGH', 'CRITICAL'].includes(incident.severity))) return;
  await tx.emergencyTriage.create({
    data: {
      incidentId: incident.id,
      engineVersion: TRIAGE_VERSION,
      priority: incident.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH'
    }
  });
}

export async function processEmergencyTriage(db: PrismaClient, now = new Date()) {
  const jobs = await db.emergencyTriage.findMany({
    where: { assessedAt: null }, orderBy: [{ queuedAt: 'asc' }, { incidentId: 'asc' }], take: 50,
    select: { incidentId: true, incident: { select: { severity: true, incidentType: true, latitude: true, locationSource: true } } }
  });
  for (const { incidentId, incident } of jobs) {
    await db.emergencyTriage.updateMany({
      where: { incidentId, assessedAt: null },
      data: { ...assessEmergency(incident), assessedAt: now }
    });
  }
}
