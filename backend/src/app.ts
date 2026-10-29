import express from 'express';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import { healthRouter } from './routes/health.routes.js';

export function createApp() {
  const app = express();

  app.use(requestId);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', healthRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}