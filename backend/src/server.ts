import { communicationEnabled, localExercise, processCommunication, processPush } from './services/communication.service.js';
import { createApp } from './app.js';
import { getPrismaClient } from './db/client.js';
import { deliverNearbyInbox, nearbyEnabled } from './services/nearbyEmergency.service.js';
import { processEmergencyTriage } from './services/emergencyTriage.service.js';
import { groundAssessmentsEnabled, processGroundAssessments } from './services/groundAssessment.service.js';
import { loadConfig } from './config/env.js';
import { attachRealtimeWebSocket } from './services/realtime.service.js';

import { demoMailbox } from './integrations/email/demoMailbox.js';

const config = loadConfig();
const app = createApp({ verificationEmailTransport: demoMailbox() });
const host = process.env.RESQ_LOCAL_DEMO === 'true' ? '127.0.0.1' : '0.0.0.0';

function scheduleWorker(name: string, processBatch: () => Promise<void>) {
  let running = false;
  let completed = 0;
  let failed = 0;
  let lastSucceededAt: string | null = null;
  let lastDurationMs: number | null = null;
  setInterval(() => {
    if (running) return;
    running = true;
    const started = performance.now();
    processBatch().then(() => {
      completed++;
      lastSucceededAt = new Date().toISOString();
    }).catch(() => {
      failed++;
      console.warn(JSON.stringify({ event: 'worker_failed', worker: name }));
    }).finally(() => {
      lastDurationMs = Math.round(performance.now() - started);
      running = false;
    });
  }, 4000).unref();
  setInterval(() => {
    console.info(JSON.stringify({ event: 'worker_summary', worker: name,
      completed, failed, running, lastSucceededAt, lastDurationMs }));
  }, 60_000).unref();
}

if (communicationEnabled()) {
  scheduleWorker('communication_inbox', () => processCommunication(getPrismaClient()));
  if (localExercise()) scheduleWorker('exercise_push', () => processPush(getPrismaClient()));
}
if (nearbyEnabled()) scheduleWorker('nearby_inbox', () => deliverNearbyInbox(getPrismaClient()));
if (groundAssessmentsEnabled()) scheduleWorker('ground_assessment', () => processGroundAssessments(getPrismaClient()));
if (process.env.EMERGENCY_TRIAGE_ENABLED === 'true') {
  scheduleWorker('emergency_triage', () => processEmergencyTriage(getPrismaClient()));
}

const server = app.listen(config.port, host, () => {
  console.log(`Backend listening on http://${host}:${config.port}`);
});
attachRealtimeWebSocket(server);
