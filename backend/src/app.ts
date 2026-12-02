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
import { createRealtimeRouter } from './routes/realtime.routes.js';

import { IncidentService } from './services/incident.service.js';
import type { RoadClosureService } from './services/roadClosure.service.js';
import type { AssistanceService } from './services/assistance.service.js';
import { RescueAssignmentService } from './services/rescueAssignment.service.js';
import { SyncService } from './services/sync.service.js';
import { WeatherService } from './services/weather.service.js';
import { HttpWeatherProvider } from './integrations/weather/httpWeatherProvider.js';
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

  app.use(requestId);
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
  app.use((req, res, next) => {
    const groundUpload = req.method === 'POST' && /^\/api\/v1\/ground-reports\/?$/i.test(req.path);
    (groundUpload ? parseGroundJson : parseJson)(req, res, next);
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
  app.use('/api/v1/relief-exercises', createReliefExercisesRouter(prismaClient));
  app.use('/api/v1/missing-person-exercises', createMissingPersonExercisesRouter(prismaClient));
  app.use('/api/v1/notifications', communicationRouter(prismaClient));
  app.use('/api/v1/operations', createOperationsRouter(prismaClient));

  const incidents = options?.incidentService || prismaClient
    ? createIncidentsRouter(options?.incidentService ?? new IncidentService(prismaClient)) : incidentsRouter;
  app.use(['/api/v1', '/api'], incidents);

  if (options?.roadClosureService) {
    app.use('/api', createRoadClosureRouter(options.roadClosureService));
  } else {
    app.use('/api', roadClosureRouter);
  }

  if (options?.assistanceService) {
    app.use('/api', createAssistanceRouter(options.assistanceService));
  } else {
    app.use('/api', assistanceRouter);
  }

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
  app.use('/api/v1', createRealtimeRouter(prismaClient));
  app.use('/api/v1', createNearbyEmergencyRouter(prismaClient));
  app.use('/api/v1', createEmergencyIntelligenceRouter(prismaClient));
  app.use('/api/v1', createGroundReportsRouter(prismaClient));
  app.use('/api/v1', createDisasterAlertsRouter(prismaClient, process.env.RESQ_LOCAL_DEMO === 'true'));

  if (options?.weatherService) {
    app.use('/api', createWeatherRouter(options.weatherService));
  } else if (process.env.WEATHER_ALERTS_ENABLED === 'true') {
    const providerUrl = process.env.WEATHER_API_URL?.trim();
    const provider = providerUrl
      ? new HttpWeatherProvider({
          name: 'Official Meteorological Service',
          baseUrl: providerUrl,
          apiKey: process.env.WEATHER_API_KEY || undefined,
          timeoutMs: Number(process.env.WEATHER_TIMEOUT_MS ?? 5000)
        })
      : undefined;
    app.use('/api', createWeatherRouter(new WeatherService(provider, prismaClient), true));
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

  if (process.env.COMMUNITY_ENABLED === 'true' ||
      (process.env.RESQ_LOCAL_DEMO === 'true' && process.env.NODE_ENV !== 'production')) {
    app.use('/api/v1/community', createCommunityRouter(prismaClient));
  }

  // Catch-all and centralized error handling
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
