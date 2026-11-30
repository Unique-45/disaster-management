import express from 'express';
import type { PrismaClient } from '@prisma/client';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import { healthRouter } from './routes/health.routes.js';
import { createAuthRouter, authRouter } from './routes/auth.routes.js';
import { createIncidentsRouter, incidentsRouter } from './routes/incidents.routes.js';
import { createRoadClosureRouter, roadClosureRouter } from './routes/roadClosure.routes.js';
import { createAssistanceRouter, assistanceRouter } from './routes/assistance.routes.js';
import { createRescueAssignmentRouter, rescueAssignmentRouter } from './routes/rescueAssignment.routes.js';
import { createSyncRouter, syncRouter } from './routes/sync.routes.js';
import { createWeatherRouter, weatherRouter } from './routes/weather.routes.js';
import { createRoutingRouter, routingRouter } from './routes/routing.routes.js';

import type { IncidentService } from './services/incident.service.js';
import type { RoadClosureService } from './services/roadClosure.service.js';
import type { AssistanceService } from './services/assistance.service.js';
import type { RescueAssignmentService } from './services/rescueAssignment.service.js';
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
  routingService?: RoutingService;
  prismaClient?: PrismaClient;
}

export function createApp(options?: AppOptions) {
  const app = express();

  app.use(requestId);
  app.use(express.json({ limit: '1mb' }));

  // API Routes
  app.use('/api', healthRouter);

  if (options?.prismaClient) {
    app.use('/api', createAuthRouter(options.prismaClient));
  } else {
    app.use('/api', authRouter);
  }

  if (options?.incidentService) {
    app.use('/api', createIncidentsRouter(options.incidentService));
  } else {
    app.use('/api', incidentsRouter);
  }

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

  if (options?.rescueAssignmentService) {
    app.use('/api', createRescueAssignmentRouter(options.rescueAssignmentService));
  } else {
    app.use('/api', rescueAssignmentRouter);
  }

  if (options?.syncService) {
    app.use('/api', createSyncRouter(options.syncService));
  } else if (options?.incidentService || options?.prismaClient) {
    app.use('/api', createSyncRouter(new SyncService(options.incidentService, options.prismaClient)));
  } else {
    app.use('/api', syncRouter);
  }

  if (options?.weatherService) {
    app.use('/api', createWeatherRouter(options.weatherService));
  } else if (options?.prismaClient) {
    app.use('/api', createWeatherRouter(new WeatherService(undefined, options.prismaClient)));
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

  // Catch-all and centralized error handling
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
