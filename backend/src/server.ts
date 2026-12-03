import { localizedWeatherEnabled, processLocalizedWeather } from './services/localizedWeather.service.js';
import { communicationEnabled, localExercise, processCommunication, processPush } from './services/communication.service.js';
import { androidPushEnabled } from './integrations/push/android.js';
import { createApp } from './app.js';
import { getPrismaClient } from './db/client.js';
import { deliverNearbyInbox, nearbyEnabled } from './services/nearbyEmergency.service.js';
import { processEmergencyTriage } from './services/emergencyTriage.service.js';
import { groundAssessmentsEnabled, processGroundAssessments } from './services/groundAssessment.service.js';
import { loadConfig } from './config/env.js';
import { purgeExpiredPollVotes } from './routes/polls.routes.js';
import { purgeExpiredAnalyticsAccess } from './services/analyticsRetention.js';

import { demoMailbox } from './integrations/email/demoMailbox.js';
import { httpsVerificationTransport } from './integrations/email/httpsVerificationTransport.js';

const config = loadConfig();
const app = createApp({ verificationEmailTransport: demoMailbox() ?? httpsVerificationTransport() });
const host = process.env.RESQ_LOCAL_DEMO === 'true' ? '127.0.0.1' : '0.0.0.0';

function scheduleWorker(name: string, processBatch: () => Promise<void>, intervalMs = 4000) {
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
  }, intervalMs).unref();
  setInterval(() => {
    console.info(JSON.stringify({ event: 'worker_summary', worker: name,
      completed, failed, running, lastSucceededAt, lastDurationMs }));
  }, 60_000).unref();
}

if (communicationEnabled()) {
  scheduleWorker('communication_inbox', () => processCommunication(getPrismaClient()));
  if (localExercise() || androidPushEnabled()) scheduleWorker('push_outbox', () => processPush(getPrismaClient()));
}
if (process.env.RESQ_POLLS_KEY) {
  scheduleWorker('poll_retention', () => purgeExpiredPollVotes(getPrismaClient()), 60_000);
}
scheduleWorker('analytics_retention', async () => {
  const purged = await purgeExpiredAnalyticsAccess(getPrismaClient());
  if (purged > 0) console.info(JSON.stringify({ event: 'analytics_retention_batch', purged }));
}, 60_000);
if (nearbyEnabled()) scheduleWorker('nearby_inbox', () => deliverNearbyInbox(getPrismaClient()));
if (groundAssessmentsEnabled()) scheduleWorker('ground_assessment', () => processGroundAssessments(getPrismaClient()));
if (localizedWeatherEnabled()) scheduleWorker('localized_weather', () => processLocalizedWeather(getPrismaClient()));
if (process.env.EMERGENCY_TRIAGE_ENABLED === 'true') {
  scheduleWorker('emergency_triage', () => processEmergencyTriage(getPrismaClient()));
}

app.listen(config.port, host, (error) => {
  if (error) {
    console.error(`Backend could not listen on http://${host}:${config.port}: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Backend listening on http://${host}:${config.port}`);
});
