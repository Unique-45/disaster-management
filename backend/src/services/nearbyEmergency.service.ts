import { enqueuePush } from './communication.service.js';
import type { IncidentReport, Prisma, PrismaClient } from '@prisma/client';
import { distanceKm } from '../utils/distance.js';

export const proximityRadiusKm = 5;
export const positionLeaseMs = 120_000;
export const closedIncidentStates = ['RESOLVED', 'REJECTED', 'DUPLICATE'] as const;
export const nearbyEnabled = () => process.env.NEARBY_INBOX_ENABLED === 'true';

export function canShareNearby(incident: IncidentReport, now: Date): boolean {
  const age = incident.locationCapturedAt ? now.getTime() - incident.locationCapturedAt.getTime() : Infinity;
  const reportAge = now.getTime() - incident.createdAt.getTime();
  return incident.reporterId !== null && incident.locationSource === 'GPS' &&
    incident.latitude !== null && incident.longitude !== null &&
    incident.locationAccuracyMeters !== null && incident.locationAccuracyMeters <= 100 &&
    age >= -15_000 && age <= positionLeaseMs &&
    reportAge >= -15_000 && reportAge <= positionLeaseMs &&
    (incident.reportKind === 'QUICK_SOS' || incident.severity === 'HIGH' || incident.severity === 'CRITICAL');
}

export async function enqueueNearbyEmergency(tx: Prisma.TransactionClient, incident: IncidentReport) {
  if (!nearbyEnabled() || !canShareNearby(incident, incident.receivedAt)) return;
  await tx.nearbyEmergencyEvent.create({
    data: { incidentId: incident.id, expiresAt: new Date(incident.receivedAt.getTime() + 30 * 60_000) }
  });
}

export async function deliverNearbyInbox(db: PrismaClient, now = new Date()) {
  await db.nearbyPosition.deleteMany({ where: { expiresAt: { lte: now } } });
  const events = await db.nearbyEmergencyEvent.findMany({
    where: { processedAt: null }, orderBy: { createdAt: 'asc' }, take: 25
  });
  for (const event of events) {
    await db.$transaction(async tx => {
      const claimed = await tx.nearbyEmergencyEvent.updateMany({
        where: { incidentId: event.incidentId, processedAt: null }, data: { processedAt: now }
      });
      if (claimed.count !== 1 || event.expiresAt <= now ||
          now.getTime() - event.createdAt.getTime() > positionLeaseMs) return;
      const incident = await tx.incidentReport.findUniqueOrThrow({ where: { id: event.incidentId } });
      if (closedIncidentStates.some(status => status === incident.status) || !canShareNearby(incident, now)) return;
      const latitude = incident.latitude!;
      const longitude = incident.longitude!;
      const reporterAccuracy = incident.locationAccuracyMeters!;
      const positions = await tx.nearbyPosition.findMany({
        where: {
          userId: { not: incident.reporterId! },
          expiresAt: { gt: now },
          latitude: { gte: latitude - 0.046, lte: latitude + 0.046 },
          user: {
            role: 'CITIZEN', isActive: true, accountLifecycleState: null,
            credential: { emailVerifiedAt: { not: null } },            sessions: { some: { role: 'CITIZEN', revokedAt: null, expiresAt: { gt: now } } }
          }
        }
      });
      const recipients: Prisma.NearbyNotificationCreateManyInput[] = [];
      for (const position of positions) {
        const distance = distanceKm(latitude, longitude, position.latitude, position.longitude);
        if (distance + (reporterAccuracy + position.accuracyMeters) / 1000 > proximityRadiusKm + 1e-9) continue;
        recipients.push({
          incidentId: incident.id, recipientId: position.userId,
          distanceBand: distance <= 1 ? 'WITHIN_1_KM' : 'WITHIN_5_KM'
        });
      }
      if (recipients.length) {
        await tx.nearbyNotification.createMany({ data: recipients, skipDuplicates: true });
        if (process.env.COMMUNICATION_ENABLED === 'true') await enqueuePush(tx,
          await tx.nearbyNotification.findMany({where:{incidentId:incident.id},select:{id:true,recipientId:true}}),now);
      }
    });
  }
}
