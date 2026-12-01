import { createApp } from './app.js';
import { getPrismaClient } from './db/client.js';
import { deliverNearbyInbox, nearbyEnabled } from './services/nearbyEmergency.service.js';
import { processEmergencyTriage } from './services/emergencyTriage.service.js';
import { groundAssessmentsEnabled, processGroundAssessments } from './services/groundAssessment.service.js';
import { loadConfig } from './config/env.js';

import { demoMailbox } from './integrations/email/demoMailbox.js';

const config = loadConfig();
const app = createApp({ verificationEmailTransport: demoMailbox() });
const host = process.env.RESQ_LOCAL_DEMO === 'true' ? '127.0.0.1' : '0.0.0.0';

function scheduleWorker(name: string, processBatch: () => Promise<void>) {
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    processBatch().catch(() => {
      console.warn(JSON.stringify({ event: 'worker_failed', worker: name }));
    }).finally(() => { running = false; });
  }, 4000).unref();
}

if (nearbyEnabled()) scheduleWorker('nearby_inbox', () => deliverNearbyInbox(getPrismaClient()));
if (groundAssessmentsEnabled()) scheduleWorker('ground_assessment', () => processGroundAssessments(getPrismaClient()));
if (process.env.EMERGENCY_TRIAGE_ENABLED === 'true') {
  scheduleWorker('emergency_triage', () => processEmergencyTriage(getPrismaClient()));
}

app.listen(config.port, host, () => {
  console.log(`Backend listening on http://${host}:${config.port}`);
});
