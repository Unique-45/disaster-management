import {
  PrismaClient,
  UserRole,
  IncidentType,
  SeverityLevel,
  LocationSource,
  IncidentStatus,
  VerificationStatus,
  RoadConditionStatus,
  AssistanceType,
  AssistanceOfferStatus,
  RescueTeamType,
  RescueAssignmentStatus,
  WeatherAlertStatus
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding development database with synthetic demo data...');

  // 1. Users
  const adminUser = await prisma.user.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      displayName: 'Exercise System Admin',
      role: UserRole.ADMIN,
      isActive: true
    }
  });

  const operatorUser = await prisma.user.upsert({
    where: { id: '00000000-0000-0000-0000-000000000002' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000002',
      displayName: 'Exercise Emergency Operator',
      role: UserRole.OPERATOR,
      isActive: true
    }
  });

  const responderUser = await prisma.user.upsert({
    where: { id: '00000000-0000-0000-0000-000000000003' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000003',
      displayName: 'Exercise Field Responder',
      role: UserRole.RESPONDER,
      isActive: true
    }
  });

  const citizenUser = await prisma.user.upsert({
    where: { id: '00000000-0000-0000-0000-000000000004' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000004',
      displayName: 'Exercise Citizen Reporter',
      role: UserRole.CITIZEN,
      isActive: true
    }
  });

  // 2. Rescue Teams
  const ndrfTeam = await prisma.rescueTeam.upsert({
    where: { name: 'NDRF Quick Response Team Alpha' },
    update: {},
    create: {
      id: '10000000-0000-0000-0000-000000000001',
      name: 'NDRF Quick Response Team Alpha',
      teamType: RescueTeamType.GENERAL_RELIEF,
      isActive: true
    }
  });

  const medicalTeam = await prisma.rescueTeam.upsert({
    where: { name: 'Mobile Emergency Medical Unit 1' },
    update: {},
    create: {
      id: '10000000-0000-0000-0000-000000000002',
      name: 'Mobile Emergency Medical Unit 1',
      teamType: RescueTeamType.MEDICAL,
      isActive: true
    }
  });

  // 3. Incident Reports
  const floodIncident = await prisma.incidentReport.upsert({
    where: { clientSubmissionId: 'seed-flood-sub-2026-001' },
    update: {},
    create: {
      id: '20000000-0000-0000-0000-000000000001',
      clientSubmissionId: 'seed-flood-sub-2026-001',
      reporterId: citizenUser.id,
      incidentType: IncidentType.FLOOD,
      description: 'Simulated flood report: River embankment overflowing near residential Sector 4.',
      latitude: 28.6139,
      longitude: 77.2090,
      severity: SeverityLevel.HIGH,
      createdAt: new Date('2026-10-31T10:00:00Z'),
      receivedAt: new Date('2026-10-31T10:00:05Z'),
      locationCapturedAt: new Date('2026-10-31T09:59:50Z'),
      locationSource: LocationSource.GPS,
      status: IncidentStatus.ASSIGNED,
      verificationStatus: VerificationStatus.VERIFIED
    }
  });

  const roadIncident = await prisma.incidentReport.upsert({
    where: { clientSubmissionId: 'seed-blockage-sub-2026-002' },
    update: {},
    create: {
      id: '20000000-0000-0000-0000-000000000002',
      clientSubmissionId: 'seed-blockage-sub-2026-002',
      reporterId: citizenUser.id,
      incidentType: IncidentType.ROAD_BLOCKAGE,
      description: 'Simulated blockage: Heavy fallen tree blocking northbound 2-lane bridge.',
      latitude: 28.6200,
      longitude: 77.2150,
      severity: SeverityLevel.MEDIUM,
      createdAt: new Date('2026-10-31T10:15:00Z'),
      receivedAt: new Date('2026-10-31T10:15:10Z'),
      locationCapturedAt: new Date('2026-10-31T10:14:55Z'),
      locationSource: LocationSource.GPS,
      status: IncidentStatus.RECEIVED,
      verificationStatus: VerificationStatus.UNVERIFIED
    }
  });

  // 4. Incident Status History
  await prisma.incidentStatusHistory.upsert({
    where: { id: '30000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '30000000-0000-0000-0000-000000000001',
      incidentId: floodIncident.id,
      previousStatus: IncidentStatus.RECEIVED,
      newStatus: IncidentStatus.ASSIGNED,
      changedByUserId: operatorUser.id,
      reason: 'Incident verified via monitoring camera; dispatched rescue team.',
      requestId: 'req-seed-001',
      createdAt: new Date('2026-10-31T10:05:00Z')
    }
  });

  // 5. Road Closure
  await prisma.roadClosure.upsert({
    where: { id: '40000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '40000000-0000-0000-0000-000000000001',
      reportedByUserId: operatorUser.id,
      description: 'Simulated road closure: Northbound bridge lane blocked by fallen tree.',
      latitude: 28.6200,
      longitude: 77.2150,
      source: 'MUNICIPAL_CORP_SIMULATED',
      reportedAt: new Date('2026-10-31T10:15:00Z'),
      receivedAt: new Date('2026-10-31T10:16:00Z'),
      expiresAt: new Date('2026-10-31T18:00:00Z'),
      verificationStatus: VerificationStatus.VERIFIED,
      status: RoadConditionStatus.ACTIVE
    }
  });

  // 6. Assistance Offer
  await prisma.assistanceOffer.upsert({
    where: { id: '50000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '50000000-0000-0000-0000-000000000001',
      incidentId: floodIncident.id,
      offeredByUserId: responderUser.id,
      assistanceType: AssistanceType.FIRST_AID,
      message: 'Simulated volunteer medic with basic life support kit available near Sector 4.',
      status: AssistanceOfferStatus.OFFERED,
      expiresAt: new Date('2026-10-31T14:00:00Z')
    }
  });

  // 7. Rescue Assignment
  await prisma.rescueAssignment.upsert({
    where: { id: '60000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '60000000-0000-0000-0000-000000000001',
      incidentId: floodIncident.id,
      rescueTeamId: ndrfTeam.id,
      status: RescueAssignmentStatus.ASSIGNED,
      assignedByUserId: operatorUser.id,
      notes: 'Simulated task: Inflatable raft evacuation for elder citizens in Sector 4.'
    }
  });

  // 8. Weather Alert
  await prisma.weatherAlert.upsert({
    where: {
      source_sourceAlertId: {
        source: 'IMD_SIMULATED',
        sourceAlertId: 'IMD-ALERT-2026-1031-01'
      }
    },
    update: {},
    create: {
      id: '70000000-0000-0000-0000-000000000001',
      source: 'IMD_SIMULATED',
      sourceAlertId: 'IMD-ALERT-2026-1031-01',
      alertType: 'HEAVY_RAINFALL',
      severity: 'HIGH',
      issuedAt: new Date('2026-10-31T06:00:00Z'),
      validFrom: new Date('2026-10-31T06:00:00Z'),
      expiresAt: new Date('2026-11-01T06:00:00Z'),
      coverage: 'Yamuna River Basin, Delhi NCR',
      sourceReference: 'https://mausam.imd.gov.in/demo',
      status: WeatherAlertStatus.ACTIVE
    }
  });

  console.log('Seed completed successfully with synthetic development data.');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
