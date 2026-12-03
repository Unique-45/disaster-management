import sharp from 'sharp';
// Exercise the running local demo through its public clients' HTTP boundaries.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const root = process.argv[2];
assert.match(root ?? '', /^\/tmp\/resq-faculty\.[A-Za-z0-9]+$/, 'Pass the private fixture directory.');
const passwords = JSON.parse(await readFile(root + '/accounts.json', 'utf8'));
const offset = Number(process.env.RESQ_DEMO_PORT_OFFSET ?? 0);
assert.ok(Number.isInteger(offset) && offset >= 0 && offset <= 57534);
const base = port => 'http://127.0.0.1:' + (port + offset);
const citizen = base(3030) + '/api/v1';
const admin = base(3001) + '/backend/api/v1';
const rescue = base(3002) + '/backend/api/v1';

async function call(origin, path, method, expected, token, body) {
  const res = await fetch(origin + path, {
    method, redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  assert.equal(res.status, expected, method + ' ' + path);
  return (await res.json()).data;
}

const signIn = async (origin, email, password, surface, expected = 200) =>
  (await call(origin, '/auth/login', 'POST', expected, null, { email, password, surface }))?.token;
const staff = await signIn(admin, 'admin@resq-demo.invalid', passwords.admin, 'admin');
const operator = await signIn(admin, 'operator@resq-demo.invalid', passwords.operator, 'admin');
const responder = await signIn(rescue, 'rescue@resq-demo.invalid', passwords.rescue, 'rescue');
const reserve = await signIn(rescue, 'reserve@resq-demo.invalid', passwords.reserve, 'rescue');
const email = randomUUID() + '@resq-demo.invalid';
const password = randomBytes(24).toString('base64url');
const credentials = { email, password };
await call(citizen, '/auth/register', 'POST', 202, null, credentials);
async function capturedMail(purpose, count) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const messages = [];
    for (const file of await readdir(root + '/mail')) {
      if (!file.endsWith('.json')) continue;
      const message = JSON.parse(await readFile(root + '/mail/' + file, 'utf8'));
      if (message.to === email && message.purpose === purpose) messages.push(message);
    }
    if (messages.length >= count) return messages;
    await delay(100);
  }
  assert.fail('Expected private exercise mail was not captured.');
}
const [challenge] = await capturedMail('verify-email', 1);
const verification = { token: challenge.token };
await call(citizen, '/auth/verify-email', 'POST', 200, null, verification);
await call(citizen, '/auth/verify-email', 'POST', 409, null, verification);
await signIn(citizen, email, password, 'citizen', 401);
const directory = await call(admin, '/operations/accounts', 'GET', 200, staff);
const account = directory.items.find(row => row.activationMailbox === email);
assert.ok(account);
const activation = '/operations/accounts/' + account.id + '/activate';
await call(admin, activation, 'POST', 403, operator);
await call(admin, activation, 'POST', 200, staff);
await call(admin, activation, 'POST', 409, staff);
const owner = await signIn(citizen, email, password, 'citizen');
console.log('Registration, single-use verification, restricted activation and citizen login passed.');

const profile = '/auth/profile';
await call(citizen, profile, 'PATCH', 400, owner, { displayName: 'Exercise citizen', role: 'ADMIN' });
await call(citizen, profile, 'PATCH', 400, owner, { displayName: 'Exercise citizen', userId: account.id });
await call(citizen, profile, 'PATCH', 200, owner, { displayName: 'Exercise citizen' });
await call(admin, profile, 'GET', 403, staff);
const ownProfile = await call(citizen, profile, 'GET', 200, owner);
assert.equal(ownProfile.displayName, 'Exercise citizen');
assert.equal(ownProfile.emailVerified, true);
assert.ok(ownProfile.maskedEmail.endsWith('***@resq-demo.invalid'));
console.log('Owner profile, email masking and forbidden field checks passed.');

const time = new Date().toISOString();
const location = { latitude: 19.076, longitude: 72.8777, capturedAt: time, accuracyMeters: 10 };
const ground = await call(citizen, '/ground-reports', 'POST', 201, owner, {
  clientSubmissionId: randomUUID(), type: 'FLOOD', description: 'Exercise: water entering houses near the market',
  observedAt: time, location, imagesBase64: [(await sharp({
    create: { width: 64, height: 64, channels: 3, background: 'blue' }
  }).jpeg().toBuffer()).toString('base64')]
});
assert.equal(ground.committed, true);
if (process.env.RESQ_CHECK_GROUND_MODEL === 'true') {
  const historyPath = '/operations/ground-reports/' + ground.id + '/assessments';
  let result;
  for (let attempt = 0; attempt < 100 && !result; attempt++) {
    const history = await call(admin, historyPath, 'GET', 200, staff);
    result = history.items.find(run => run.outcome === 'ASSESSED')?.result;
    if (!result) await delay(1000);
  }
  assert.equal(result?.schemaVersion, 'ground-model-1/v1');
  assert.equal(result.submissionId, ground.id);
  assert.equal(result.images[0].status, 'classified');
  assert.equal(result.needsHumanReview, true);
  console.log('Committed Model 1 assessment through the scoped Admin proxy passed.');
}
assert.equal((await call(admin, '/operations/ground-reports/' + ground.id + '/photos/1', 'GET', 200, staff)).integrityVerified, true);
await call(admin, '/operations/ground-reports/' + ground.id + '/review', 'PATCH', 200, staff, {
  revision: 1, status: 'VERIFIED', useful: true, notes: 'Synthetic fixture reviewed.', citizenReason: 'Exercise observation reviewed.',
  incidentId: null, relatedId: null
});
const record = (await call(citizen, '/ground-reports', 'GET', 200, owner)).items.find(row => row.id === ground.id);
assert.equal(record.status, 'VERIFIED');
assert.equal(record.reviews[0].citizenReason, 'Exercise observation reviewed.');
assert.equal(record.reviews[0].notes, undefined);
console.log('Ground observation, authorized human decision and citizen readback passed.');

const emergency = { clientSubmissionId: randomUUID(), reportKind: 'QUICK_SOS', incidentType: 'OTHER',
  description: 'Synthetic Quick SOS rehearsal', createdAt: time, latitude: location.latitude, longitude: location.longitude,
  locationSource: 'GPS', locationAccuracyMeters: 10, locationCapturedAt: time };
const receipt = await call(citizen, '/emergencies', 'POST', 201, owner, emergency);
assert.equal(receipt.committed, true);
const replay = await call(citizen, '/emergencies', 'POST', 200, owner, emergency);
assert.equal(replay.reportId, receipt.reportId);
assert.equal(replay.duplicate, true);
const incident = '/emergencies/' + receipt.reportId;
await call(admin, incident, 'GET', 200, staff);
const followup = { submissionId: randomUUID(), message: 'Synthetic update from the exercise assembly point.' };
const followupReceipts = await Promise.all([0, 1].map(async () => {
  const response = await fetch(citizen + incident + '/followups', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + owner },
    body: JSON.stringify(followup)
  });
  assert.ok([200, 201].includes(response.status));
  return (await response.json()).data;
}));
assert.deepEqual(followupReceipts.map(result => result.duplicate).sort(), [false, true]);
assert.ok(followupReceipts.every(result => result.committed && result.receivedAt === followupReceipts[0].receivedAt));
await call(citizen, incident + '/followups', 'POST', 409, owner, {
  ...followup, message: 'Conflicting text for the same exercise update.'
});
const otherCitizen = await signIn(citizen, 'helper@resq-demo.invalid', passwords.helper, 'citizen');
await call(citizen, incident + '/followups', 'GET', 404, otherCitizen);
await call(citizen, incident + '/followups', 'POST', 404, otherCitizen, followup);
await call(rescue, incident + '/followups', 'GET', 403, responder);
const followups = await call(admin, incident + '/followups', 'GET', 200, staff);
assert.equal(followups.items.length, 1);
assert.equal(followups.items.find(row => row.submissionId === followup.submissionId)?.message, followup.message);
for (const status of ['UNDER_REVIEW', 'VERIFIED']) {
  await call(admin, incident + '/status', 'PATCH', 200, staff, { status, reason: 'Reviewed synthetic exercise location.' });
}
const teams = await call(admin, '/rescue-teams', 'GET', 200, staff);
const team = teams.items.find(row => row.name === 'Exercise Flood Response');
const assignment = await call(admin, '/rescue-assignments', 'POST', 201, staff, {
  incidentId: receipt.reportId, rescueTeamId: team.id
});
const assigned = '/rescue-assignments/' + assignment.id;
await call(rescue, assigned, 'GET', 404, reserve);
await call(rescue, assigned + '/status', 'PATCH', 409, responder, { status: 'ACKNOWLEDGED' });
await call(admin, assigned + '/status', 'PATCH', 200, staff, {
  status: 'DISPATCHED', notes: 'The coordinating authority recorded exercise dispatch.'
});
for (const status of ['ACKNOWLEDGED', 'EN_ROUTE']) {
  await call(rescue, assigned + '/status', 'PATCH', 200, responder, { status });
}
assert.equal((await call(citizen, incident, 'GET', 200, owner)).status, 'IN_PROGRESS');
await call(rescue, assigned + '/status', 'PATCH', 200, responder, { status: 'ON_SCENE' });
const proposal = await call(rescue, assigned + '/status', 'PATCH', 200, responder, {
  status: 'COMPLETED', notes: 'The exercise team completed the evacuation and checked the assembly register.'
});
await call(admin, incident + '/status', 'PATCH', 200, operator, {
  status: 'RESOLVED', recommendation: { assignmentId: assignment.id, completedAt: proposal.completedAt },
  reason: 'Reviewed the exercise field evidence and accepted the recommendation.'
});
assert.equal((await call(citizen, incident, 'GET', 200, owner)).status, 'RESOLVED');
console.log('Quick SOS receipt, retry, citizen follow-up, team scope, field evidence, Operator resolution and citizen readback passed.');

const sessionsPath = '/auth/sessions';
const peerSession = await signIn(citizen, email, password, 'citizen');
const { items: sessions } = await call(citizen, sessionsPath, 'GET', 200, owner);
assert.equal(sessions.length, 2);
const current = sessions.find(session => session.current);
const peer = sessions.find(session => !session.current);
assert.ok(current && peer);
assert.deepEqual(Object.keys(peer).sort(), ['createdAt', 'current', 'expiresAt', 'id']);
const helperToken = await signIn(citizen, 'citizen@resq-demo.invalid', passwords.citizen, 'citizen');
await call(citizen, sessionsPath + '/' + peer.id + '/revoke', 'POST', 404, helperToken);
await call(citizen, sessionsPath, 'GET', 403, staff);
await call(citizen, sessionsPath + '/' + current.id + '/revoke', 'POST', 400, owner);
await call(citizen, sessionsPath + '/' + peer.id + '/revoke', 'POST', 200, owner);
await call(citizen, '/auth/me', 'GET', 401, peerSession);
await call(citizen, '/auth/me', 'GET', 200, owner);
await call(citizen, '/auth/logout', 'POST', 200, helperToken);
console.log('Owner session list, cross-account denial and immediate remote revocation passed.');

const requestReset = '/auth/password-reset/request';
const completeReset = '/auth/password-reset/complete';
const resetRequest = () => call(citizen, requestReset, 'POST', 202, null, { email });
const unknown = await call(citizen, requestReset, 'POST', 202, null, { email: randomUUID() + '@resq-demo.invalid' });
assert.deepEqual(await resetRequest(), unknown);
const [firstReset] = await capturedMail('password-reset', 1);
assert.ok(Math.abs(Date.parse(firstReset.expiresAt) - Date.now() - 900000) < 10000);
await resetRequest();
const secondMessages = await capturedMail('password-reset', 2);
await Promise.all(Array.from({ length: 4 }, resetRequest));
const thirdMessages = await capturedMail('password-reset', 3);
assert.equal(thirdMessages.length, 3);
const latest = thirdMessages.find(message => !secondMessages.some(previous => previous.token === message.token));
const newPassword = randomBytes(24).toString('base64url');
await call(citizen, completeReset, 'POST', 409, null, { token: firstReset.token, password: newPassword });
const secondSession = await signIn(citizen, email, password, 'citizen');
await call(citizen, completeReset, 'POST', 200, null, { token: latest.token, password: newPassword });
await call(citizen, completeReset, 'POST', 409, null, { token: latest.token, password: newPassword });
await call(citizen, '/auth/me', 'GET', 401, owner);
await call(citizen, '/auth/me', 'GET', 401, secondSession);
await signIn(citizen, email, password, 'citizen', 401);
const recovered = await signIn(citizen, email, newPassword, 'citizen');
assert.deepEqual(await resetRequest(), unknown);
assert.equal((await capturedMail('password-reset', 3)).length, 3);
console.log('Password reset envelope, request quota, token replacement, replay denial, session revocation and new credential passed.');
for (const [origin, token] of [[admin, staff], [admin, operator], [rescue, responder], [rescue, reserve], [citizen, recovered]]) {
  await call(origin, '/auth/logout', 'POST', 200, token);
}
