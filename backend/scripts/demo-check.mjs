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
let challenge;
for (let i = 0; i < 30 && !challenge; i++) {
  for (const file of await readdir(root + '/mail')) {
    if (!file.endsWith('.json')) continue;
    const message = JSON.parse(await readFile(root + '/mail/' + file, 'utf8'));
    if (message.to === email) challenge = { token: message.token };
  }
  if (!challenge) await delay(100);
}
assert.ok(challenge, 'Verification captured in private local mailbox');
await call(citizen, '/auth/verify-email', 'POST', 200, null, challenge);
await call(citizen, '/auth/verify-email', 'POST', 409, null, challenge);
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
  observedAt: time, location, imageBase64: null
});
assert.equal(ground.committed, true);
await call(admin, '/operations/ground-reports/' + ground.id + '/review', 'PATCH', 200, staff, {
  revision: 1, status: 'VERIFIED', notes: 'Synthetic fixture reviewed.', citizenReason: 'Exercise observation reviewed.',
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
for (const status of ['UNDER_REVIEW', 'VERIFIED']) {
  await call(admin, incident + '/status', 'PATCH', 200, staff, { status, reason: 'Reviewed synthetic exercise location.' });
}
const teams = await call(admin, '/rescue-teams', 'GET', 200, staff);
const team = teams.items.find(row => row.name === 'Demo Flood Response');
const assignment = await call(admin, '/rescue-assignments', 'POST', 201, staff, {
  incidentId: receipt.reportId, rescueTeamId: team.id
});
const assigned = '/rescue-assignments/' + assignment.id;
await call(rescue, assigned, 'GET', 404, reserve);
for (const status of ['ACKNOWLEDGED', 'EN_ROUTE']) {
  await call(rescue, assigned + '/status', 'PATCH', 200, responder, { status });
}
assert.equal((await call(citizen, incident, 'GET', 200, owner)).status, 'IN_PROGRESS');
console.log('Quick SOS receipt, replay, Admin assignment, team scope, acknowledgement and citizen readback passed.');
for (const [origin, token] of [[admin, staff], [admin, operator], [rescue, responder], [rescue, reserve], [citizen, owner]]) {
  await call(origin, '/auth/logout', 'POST', 200, token);
}
