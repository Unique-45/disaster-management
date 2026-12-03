import { communityEnabled } from './services/communityDeployment.js';
import { createLocalizedWeatherRouter } from './routes/localizedWeather.routes.js';
import { createRelayRouter } from './routes/relay.routes.js';
import { communicationRouter } from './routes/communication.routes.js';
import { allowedCitizenOrigin } from './middleware/citizenWebOrigin.js';
import express from 'express';
import type { PrismaClient } from '@prisma/client';
import { loadRegistrationConfig } from './config/env.js';
import { ServiceUnavailableError } from './utils/errors.js';
import { logDatabaseFailure } from './db/client.js';
import type { VerificationEmailTransport } from './integrations/email/verificationEmailTransport.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import { createHealthRouter } from './routes/health.routes.js';
import { checkReadiness, createReadinessCheck, type ReadinessCheck } from './db/readiness.js';
import { createAuthRouter, authRouter, createVersionedAuthRouter } from './routes/auth.routes.js';
import { createIncidentsRouter, incidentsRouter } from './routes/incidents.routes.js';
import { createRoadClosureRouter, roadClosureRouter } from './routes/roadClosure.routes.js';
import { createAssistanceRouter, assistanceRouter } from './routes/assistance.routes.js';
import { createRescueAssignmentRouter, rescueAssignmentRouter } from './routes/rescueAssignment.routes.js';
import { operationalCasesRouter } from './routes/operationalCases.routes.js';
import { caseSettlementRouter } from './routes/caseSettlement.routes.js';
import { privilegedAccessRouter } from './routes/privilegedAccess.routes.js';
import { learningRouter } from './routes/learning.routes.js';
import { analyticsRouter } from './routes/analytics.routes.js';
import { pollsRouter } from './routes/polls.routes.js';
import { operationalReliefRouter } from './routes/operationalRelief.routes.js';
import { createReliefExercisesRouter } from './routes/reliefExercises.routes.js';
import { createMissingPersonExercisesRouter } from './routes/missingPersonExercises.routes.js';
import { createOperationsRouter } from './routes/operations.routes.js';
import { createCommunityRouter } from './routes/community.routes.js';
import { createSyncRouter, syncRouter } from './routes/sync.routes.js';
import { createNearbyEmergencyRouter } from './routes/nearbyEmergency.routes.js';
import { createEmergencyIntelligenceRouter } from './routes/emergencyIntelligence.routes.js';
import { maximumGroundRequestBytes } from './services/groundReportEvidence.js';
import { createGroundReportsRouter } from './routes/groundReports.routes.js';
import { createDisasterAlertsRouter } from './routes/disasterAlerts.routes.js';
import { createCurrentWeatherRouter } from './routes/currentWeather.routes.js';
import { createWeatherRouter, weatherRouter } from './routes/weather.routes.js';
import { createRoutingRouter, routingRouter } from './routes/routing.routes.js';

import { IncidentService } from './services/incident.service.js';
import type { RoadClosureService } from './services/roadClosure.service.js';
import { AssistanceService } from './services/assistance.service.js';
import { RescueAssignmentService } from './services/rescueAssignment.service.js';
import { SyncService } from './services/sync.service.js';
import { WeatherService } from './services/weather.service.js';
import { RoutingService } from './services/routing.service.js';

export interface AppOptions {
  incidentService?: IncidentService;
  roadClosureService?: RoadClosureService;
  assistanceService?: AssistanceService;
  rescueAssignmentService?: RescueAssignmentService;
  syncService?: SyncService;
  weatherService?: WeatherService;
  forecastEnv?: NodeJS.ProcessEnv;
  routingService?: RoutingService;
  prismaClient?: PrismaClient;
  readinessCheck?: ReadinessCheck;
  verificationEmailTransport?: VerificationEmailTransport;
  registrationEnv?: NodeJS.ProcessEnv;
}

export function createApp(options?: AppOptions) {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use((req, res, next) => {
    const origin = req.get('Origin');
    res.vary('Origin');
    if (!origin || !allowedCitizenOrigin(origin)) return next();
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-ResQ-Session, X-ResQ-Session-Id');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.set('Access-Control-Expose-Headers', 'X-Request-Id');
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    next();
  });
  const parseJson = express.json({ limit: '1mb' });
  const parseGroundJson = express.json({ limit: maximumGroundRequestBytes, inflate: false });
  const parseSettlementJson = express.json({ limit: '8kb', inflate: false });
  app.use((req, res, next) => {
    if (req.method === 'POST' && /^\/api\/v1\/ground-reports\/?$/i.test(req.path)) {
      return parseGroundJson(req, res, next);
    }
    if (req.method === 'POST' && /^\/api\/v1\/case-settlement\/?$/i.test(req.path)) {
      return parseSettlementJson(req, res, next);
    }
    return parseJson(req, res, next);
  });

  // API Routes
  const prismaClient = options?.prismaClient;
  app.locals.prismaClient = prismaClient;
  const baseReadiness = options?.readinessCheck
    ?? (prismaClient ? createReadinessCheck(() => prismaClient) : checkReadiness);
  const config = loadRegistrationConfig(options?.registrationEnv);
  const transport = options?.verificationEmailTransport;
  const a4Ready = options?.readinessCheck ?? createReadinessCheck(prismaClient ? () => prismaClient : undefined, undefined, true);
  const a4Status = !config.requested ? 'disabled' : !config.hmacKey ? 'invalid_hmac' : !config.validProxies
    ? 'invalid_proxy_configuration' : typeof transport?.sendVerificationEmail !== 'function' ? 'transport_unavailable' : 'configured';
  if (a4Status === 'configured' && config.trustedProxies.length) app.set('trust proxy', config.trustedProxies);
  const registration = a4Status === 'configured' && config.hmacKey && transport ? {
    hmacKey: config.hmacKey, transport, trustedProxyEnabled: config.trustedProxies.length > 0, ready: a4Ready
  } : undefined;
  app.get('/api/ready', async (_req, res, next) => {
    if (!config.requested) {
      res.setHeader('X-A4-Readiness', 'disabled');
      return next();
    }
    let ready = false;
    try {
      ready = Boolean(registration) && await a4Ready();
    } catch {
      // Report a stable dependency state without the underlying error or configuration.
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-A4-Readiness', registration ? (ready ? 'ready' : 'database_or_schema_unavailable') : a4Status);
    if (!ready) {
      if (registration) logDatabaseFailure('readiness_probe', 'A4_DATABASE_OR_SCHEMA_UNAVAILABLE', res.locals.requestId);
      return next(new ServiceUnavailableError());
    }
    res.json({ success: true, data: { status: 'ready' }, requestId: res.locals.requestId });
  });
  app.use('/api', createHealthRouter(baseReadiness));

  if (options?.prismaClient) {
    app.use('/api', createAuthRouter(options.prismaClient));
  } else {
    app.use('/api', authRouter);
  }
  app.use('/api/v1/auth', createVersionedAuthRouter(prismaClient, registration));
  app.use('/api/v1/privileged-access', privilegedAccessRouter(prismaClient));
  app.use('/api/v1/learning', learningRouter());
  app.use('/api/v1/analytics', analyticsRouter(prismaClient));
  app.use('/api/v1/polls', pollsRouter(prismaClient));
  app.use('/api/v1/relief', operationalReliefRouter(prismaClient));
  app.use('/api/v1/private-cases', operationalCasesRouter(prismaClient));
  app.use('/api/v1/case-settlement', caseSettlementRouter(prismaClient));
  app.use('/api/v1/relief-exercises', createReliefExercisesRouter(prismaClient));
  app.use('/api/v1/missing-person-exercises', createMissingPersonExercisesRouter(prismaClient));
  app.use('/api/v1/notifications', communicationRouter(prismaClient));
  app.use('/api/v1/operations', createOperationsRouter(prismaClient));
  app.use('/api/v1/relay', createRelayRouter(prismaClient, options?.incidentService));

  const incidents = options?.incidentService || prismaClient
    ? createIncidentsRouter(options?.incidentService ?? new IncidentService(prismaClient)) : incidentsRouter;
  app.use(['/api/v1', '/api'], incidents);

  if (options?.roadClosureService) {
    app.use('/api', createRoadClosureRouter(options.roadClosureService));
  } else {
    app.use('/api', roadClosureRouter);
  }

  const assistance = options?.assistanceService || prismaClient
    ? createAssistanceRouter(options?.assistanceService ?? new AssistanceService(prismaClient))
    : assistanceRouter;
  app.use(['/api/v1', '/api'], assistance);

  const assignments = options?.rescueAssignmentService || prismaClient
    ? createRescueAssignmentRouter(options?.rescueAssignmentService ?? new RescueAssignmentService(prismaClient)) : rescueAssignmentRouter;
  app.use(['/api/v1', '/api'], assignments);

  if (options?.syncService) {
    app.use(['/api/v1', '/api'], createSyncRouter(options.syncService));
  } else if (options?.incidentService || options?.prismaClient) {
    app.use(['/api/v1', '/api'], createSyncRouter(new SyncService(options.incidentService, options.prismaClient)));
  } else {
    app.use(['/api/v1', '/api'], syncRouter);
  }

  app.use('/api/v1', createCurrentWeatherRouter(options?.forecastEnv));
  app.use('/api/v1', createLocalizedWeatherRouter(prismaClient));
  app.use('/api/v1', createNearbyEmergencyRouter(prismaClient));
  app.use('/api/v1', createEmergencyIntelligenceRouter(prismaClient));
  app.use('/api/v1', createGroundReportsRouter(prismaClient));
  app.use('/api/v1', createDisasterAlertsRouter(prismaClient, process.env.RESQ_LOCAL_DEMO === 'true'));

  if (options?.weatherService) {
    app.use('/api', createWeatherRouter(options.weatherService));
  } else if (options?.prismaClient) {
    app.use('/api', createWeatherRouter(new WeatherService(undefined, options.prismaClient), false));
  } else {
    app.use('/api', weatherRouter);
  }

  if (options?.routingService) {
    app.use('/api', createRoutingRouter(options.routingService));
  } else if (options?.prismaClient) {
    app.use('/api', createRoutingRouter(new RoutingService(undefined, options.prismaClient)));
  } else {
    app.use('/api', routingRouter);
  }

  if (communityEnabled()) {
    app.use('/api/v1/community', createCommunityRouter(prismaClient));
  }

  // Catch-all and centralized error handling
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
