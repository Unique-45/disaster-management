import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { processCommunication } from '../../src/services/communication.service.js';

test('restricted missing-person and compensation workflows commit atomically on disposable MySQL', {
  skip: process.env.RUN_COMMUNITY_WALLET_TEST !== 'true', timeout: 90_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>`
    SELECT @@datadir AS datadir, @@skip_networking AS offline
  `;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));
  const accounts = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  process.env.RESQ_CASE_POLICY = JSON.stringify({
    version: 'fixture-1', currency: 'INR', maxApprovedMinor: 200000, retentionDays: 1,
    areas: [{ key: 'fixture-cases', label: 'Fixture', south: 28, north: 29, west: 77, east: 78 }]
  });
  process.env.RESQ_CASE_EVIDENCE_KEY = 'e1'.repeat(32);
  const api = request(createApp({ prismaClient: db }));
  const endpoint = '/api/v1/private-cases';
  const login = async (name: string, surface: string) => {
    const response = await api.post('/api/v1/auth/login').send({
      email: name + '@resq-demo.invalid', password: accounts[name], surface
    }).expect(200);
    return { id: response.body.data.user.id as string, auth: 'Bearer ' + response.body.data.token };
  };
  const owner = await login('citizen', 'citizen');
  const helper = await login('helper', 'citizen');
  const responder = await login('rescue', 'rescue');
  const otherTeam = await login('reserve', 'rescue');
  const reviewer = await login('admin', 'admin');
  const authority = await login('reviewer', 'admin');
  const noGrant = await login('operator', 'admin');
  const grant = async (userId: string, permissions: ('READ' | 'LOCATION' | 'ASSIGN' | 'REVIEW' |
    'CASE_DECIDE' | 'CASE_PAYMENT' | 'CASE_RETAIN')[], role: 'ADMIN' | 'OPERATOR' = 'ADMIN') =>
    db.staffJurisdictionGrant.createMany({ data: permissions.map(permission => ({ userId, role,
      jurisdictionKey: 'fixture-cases', permission, validFrom: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() + 86_400_000) })) });
  await grant(reviewer.id, ['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'CASE_DECIDE', 'CASE_RETAIN']);
  await grant(authority.id, ['READ', 'LOCATION', 'CASE_DECIDE', 'CASE_PAYMENT']);
  await grant(noGrant.id, ['READ', 'LOCATION', 'REVIEW'], 'OPERATOR');
  const get = (actor: typeof owner, path = '') => api.get(endpoint + path).set('Authorization', actor.auth);
  const post = (actor: typeof owner, path: string, payload: object) =>
    api.post(endpoint + path).set('Authorization', actor.auth).send(payload);
  const patch = (record: { id: string; revision: number }, actor: typeof owner, action: string, more = {}, requestId = randomUUID()) =>
    api.patch(endpoint + '/' + record.id).set('Authorization', actor.auth)
      .send({ revision: record.revision, action, requestId, reason: 'Fixture evidence and procedure.', ...more });
  const act = async (record: { id: string; revision: number }, actor: typeof owner, action: string, more = {}) =>
    (await patch(record, actor, action, more).expect(200)).body.data;
  const location = { latitude: 28.51, longitude: 77.21, label: 'Confidential location label',
    provenance: 'REPORTED_COORDINATES' };
  const time = new Date(Date.now() - 10000).toISOString();
  const photo = (await sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } }).jpeg().toBuffer()).toString('base64');
  const missing = {
    requestId: randomUUID(), kind: 'MISSING_PERSON', photo,
    details: { name: 'Confidential fixture person', age: 12, physicalDescription: 'Fixture description', clothing: 'Blue',
      location, lastSeenAt: time, circumstances: 'Fixture circumstances', reporterContact: 'confidential contact',
      relationship: 'Family', vulnerable: true, contactAuthorized: true, locationAuthorized: true, declaration: true }
  };
  await api.get(endpoint).expect(401);
  await post(owner, '', { ...missing, photo: 'not-an-image' }).expect(400);
  await post(owner, '', { ...missing, details: { ...missing.details, location: { ...location, latitude: 98 } } }).expect(400);
  let person = (await post(owner, '', missing).expect(201)).body.data.record;
  assert.match(person.reference, /^MP-[A-F0-9]{32}$/);
  assert.equal((await post(owner, '', missing).expect(200)).body.data.record.id, person.id);
  assert.equal((await post(owner, '', { ...missing, requestId: randomUUID() }).expect(200)).body.data.record.id, person.id);
  await post(owner, '', { ...missing, details: { ...missing.details, age: 13 } }).expect(409);
  const related = (await post(helper, '', { ...missing, requestId: randomUUID() }).expect(201)).body.data.record;
  const queue = (await get(authority, '/' + person.id).expect(200)).body.data;
  assert.equal(queue.details, undefined);
  assert.deepEqual(queue.files, []);
  await get(helper, '/' + person.id).expect(404);
  assert.equal((await get(reviewer, '?kind=MISSING_PERSON&status=SUBMITTED&q=' + person.reference).expect(200)).body.data.items.length, 1);
  const privateDetail = (await get(owner, '/' + person.id).expect(200)).body.data;
  assert.equal(privateDetail.details.reporterContact, 'confidential contact');
  const missingPhotoId = privateDetail.files[0].id;
  await get(helper, '/' + person.id + '/evidence/' + missingPhotoId).expect(404);
  assert.equal((await get(owner, '/' + person.id + '/evidence/' + missingPhotoId).expect(200)).body.data.mediaType, 'image/jpeg');
  const storedPerson = await db.operationalCase.findUniqueOrThrow({ where: { id: person.id } });
  assert.ok(!Buffer.from(storedPerson.details!).includes(Buffer.from('Confidential fixture person')));
  person = await act(person, reviewer, 'ASSIGN_REVIEWER', { subjectId: reviewer.id });
  assert.equal((await get(reviewer, '/' + person.id).expect(200)).body.data.related[0].id, related.id);
  await patch(person, authority, 'OPEN_REVIEW').expect(404);
  person = await act(person, reviewer, 'OPEN_REVIEW');
  person = await act(person, reviewer, 'VERIFY_CASE');
  const unlinkedInput = { requestId: randomUUID(), description: 'Independent fixture lead', seenAt: time, location, locationAuthorized: true, declaration: true, photo };
  const lead = (await post(helper, '/sightings', unlinkedInput).expect(200)).body.data;
  assert.equal(lead.status, 'UNVERIFIED');
  assert.equal((await post(helper, '/sightings', { ...unlinkedInput, requestId: randomUUID() }).expect(200)).body.data.id, lead.id);
  await get(authority, '/sightings/' + lead.id).expect(404);
  await get(reviewer, '/sightings/' + lead.id).expect(200);
  person = await act(person, reviewer, 'LINK_SIGHTING', { subjectId: lead.id });
  person = await act(person, reviewer, 'REVIEW_SIGHTING', { subjectId: lead.id });
  person = await act(person, reviewer, 'VERIFY_SIGHTING', { subjectId: lead.id });
  assert.equal(person.status, 'VERIFIED');
  assert.equal((await get(helper, '/sightings').expect(200)).body.data.items[0].status, 'VERIFIED');
  const badLead = (await post(helper, '/sightings', { ...unlinkedInput, requestId: randomUUID(),
    reference: person.reference, description: 'Inconsistent fixture lead' }).expect(200)).body.data;
  person = await act(person, reviewer, 'REVIEW_SIGHTING', { subjectId: badLead.id });
  person = await act(person, reviewer, 'REJECT_SIGHTING', { subjectId: badLead.id });
  const responderUser = await db.user.findUniqueOrThrow({ where: { id: responder.id } });
  const team = await db.rescueTeam.findUniqueOrThrow({ where: { id: responderUser.rescueTeamId! } });
  await db.rescueTeam.update({ where: { id: team.id }, data: { jurisdictionKey: 'fixture-cases' } });
  person = await act(person, reviewer, 'ASSIGN_SEARCH', { subjectId: team.id });
  const teamView = (await get(responder, '/' + person.id).expect(200)).body.data;
  assert.equal(teamView.details.reporterContact, undefined);
  assert.deepEqual(teamView.files, []);
  await get(otherTeam, '/' + person.id).expect(404);
  person = await act(person, responder, 'SEARCH_UPDATE');
  person = await act(person, responder, 'PROPOSE_MATCH');
  await patch(person, reviewer, 'CONFIRM_FOUND', { evidenceIds: [missingPhotoId], authorityReference: 'Identity-check-1' }).expect(400);
  const fieldEvidence = (await post(responder, '/' + person.id + '/evidence', {
    requestId: randomUUID(), mediaType: 'text/plain', content: 'Fixture field identity verification notes.'
  }).expect(200)).body.data;
  person = await act(person, reviewer, 'CONFIRM_FOUND', { evidenceIds: [fieldEvidence.id], authorityReference: 'Identity-check-1' });
  await patch(person, reviewer, 'REUNITE', { verifiedContact: true, authorityReference: 'Reunion-1' }).expect(400);
  person = await act(person, reviewer, 'VERIFY_GUARDIAN', { verifiedContact: true, authorityReference: 'Guardian-check-1' });
  person = await act(person, reviewer, 'REUNITE', { verifiedContact: true, authorityReference: 'Reunion-1' });
  person = await act(person, reviewer, 'CLOSE');
  person = await act(person, reviewer, 'REOPEN');
  assert.equal(person.status, 'UNDER_REVIEW');

  const compensation = { requestId: randomUUID(), kind: 'COMPENSATION', photo,
    details: { applicantName: 'Fixture applicant', applicantContact: 'Fixture contact', propertyReference: 'Asset-1',
      propertyDetails: 'Fixture property', disasterType: 'Flood', incidentReference: 'Event-1', category: 'PROPERTY',
      location, description: 'Fixture damage', estimateMinor: 120000, locationAuthorized: true, declaration: true } };
  await post(owner, '', { ...compensation, details: { ...compensation.details, category: 'UNKNOWN' } }).expect(400);
  let claim = (await post(owner, '', compensation).expect(201)).body.data.record;
  assert.match(claim.reference, /^COMP-/);
  const firstPage = (await get(owner, '?limit=1').expect(200)).body.data;
  assert.equal(firstPage.items.length, 1);
  assert.equal(firstPage.nextCursor, firstPage.items[0].id);
  const lastPage = (await get(owner, '?limit=1&cursor=' + firstPage.nextCursor).expect(200)).body.data;
  assert.equal(lastPage.items.length, 1);
  assert.equal(lastPage.nextCursor, null);
  assert.deepEqual(new Set([...firstPage.items, ...lastPage.items].map(row => row.id)), new Set([claim.id, person.id]));
  await get(helper, '?limit=1&cursor=' + firstPage.nextCursor).expect(404);
  await get(owner, '?kind=COMPENSATION&cursor=' + person.id).expect(404);
  await get(owner, '?limit=51').expect(400);
  await post(owner, '', { ...compensation, requestId: randomUUID() }).expect(409);
  await get(helper, '/' + claim.id).expect(404);
  claim = await act(claim, reviewer, 'ASSIGN_REVIEWER', { subjectId: reviewer.id });
  claim = await act(claim, reviewer, 'OPEN_REVIEW');
  claim = await act(claim, reviewer, 'REQUEST_INFORMATION');
  await patch(claim, owner, 'RESUBMIT').expect(400);
  await post(owner, '/' + claim.id + '/evidence', { requestId: randomUUID(), mediaType: 'image/jpeg', content: 'malware' }).expect(400);
  await post(helper, '/' + claim.id + '/evidence', { requestId: randomUUID(), mediaType: 'image/jpeg', content: 'malware' }).expect(404);
  const evidence = (await post(owner, '/' + claim.id + '/evidence', {
    requestId: randomUUID(), mediaType: 'text/plain', content: 'Fixture supporting document.'
  }).expect(200)).body.data;
  claim = await act(claim, owner, 'RESUBMIT');
  const assessment = { evidenceIds: [evidence.id], eligibility: 'ELIGIBLE', checklist: { identity: true, disaster: true, damage: true } };
  claim = await act(claim, reviewer, 'ASSESS_ELIGIBILITY', assessment);
  const approval = { amountMinor: 110000, authorityReference: 'Approval-1' };
  await patch(claim, owner, 'APPROVE', approval).expect(404);
  await patch(claim, reviewer, 'APPROVE', approval).expect(409);
  await patch(claim, authority, 'APPROVE', { ...approval, amountMinor: 300000 }).expect(400);
  const replayId = randomUUID();
  const secondId = randomUUID();
  const attempts = await Promise.all([
    patch(claim, authority, 'APPROVE', approval, replayId), patch(claim, authority, 'APPROVE', approval, secondId)
  ]);
  assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409]);
  const approved = attempts.find(result => result.status === 200)!;
  assert.equal(approved.body.data.approvedMinor, approval.amountMinor);
  const winningId = attempts[0] === approved ? replayId : secondId;
  assert.equal((await patch(claim, authority, 'APPROVE', approval, winningId).expect(200)).body.data.revision,
    approved.body.data.revision);
  const processing = await act(approved.body.data, authority, 'START_DISBURSEMENT', { authorityReference: 'Payment-record-1' });
  assert.equal(processing.status, 'PAYMENT_PROCESSING');
  await patch(processing, authority, 'START_DISBURSEMENT', { authorityReference: 'Payment-record-2' }).expect(409);
  await patch(processing, reviewer, 'CLOSE').expect(409);
  const feedPath = '/api/v1/case-settlement';
  await api.post(feedPath).send({}).expect(503);
  await api.post(feedPath).send({ oversized: 'a'.repeat(9000) }).expect(413);
  const settlementKey = randomBytes(32);
  process.env.RESQ_CASE_SETTLEMENT_KEY = settlementKey.toString('hex');
  process.env.RESQ_CASE_SETTLEMENT_SOURCE = JSON.stringify({ source: 'fixture-payment', jurisdictions: ['fixture-cases'] });
  const event = { source: 'fixture-payment', eventId: randomUUID(), settlementReference: 'fixture-settlement-1',
    policyVersion: 'fixture-1', disbursementReference: 'Payment-record-1', amountMinor: approval.amountMinor,
    currency: 'INR', settledAt: new Date().toISOString() };
  const deliver = (body = event, sentAt = String(Date.now()), signedBody = body) => {
    const canonical = [signedBody.source, signedBody.eventId, signedBody.settlementReference, signedBody.policyVersion,
      signedBody.disbursementReference, signedBody.amountMinor, signedBody.currency, signedBody.settledAt];
    const signature = createHmac('sha256', settlementKey)
      .update(JSON.stringify(['resq-case-settlement-v1', sentAt, canonical])).digest('hex');
    return api.post(feedPath).set('X-ResQ-Settlement-Time', sentAt).set('X-ResQ-Settlement-Signature', signature).send(body);
  };
  await api.post(feedPath).set('Authorization', authority.auth).send(event).expect(401);
  await deliver(event, String(Date.now() - 360_000)).expect(401);
  await deliver({ ...event, amountMinor: 123 }, String(Date.now()), event).expect(401);
  await deliver({ ...event, amountMinor: 123 }).expect(409);
  await deliver({ ...event, settledAt: new Date(Date.now() - 360_000).toISOString() }).expect(409);
  assert.equal((await get(owner, '/' + processing.id).expect(200)).body.data.status, 'PAYMENT_PROCESSING');
  const settlementAttempts = await Promise.all([deliver(), deliver()]);
  assert.deepEqual(settlementAttempts.map(result => result.status).sort(), [200, 201]);
  assert.equal(await db.operationalCaseSettlement.count({ where: { caseId: processing.id } }), 1);
  const paid = (await get(owner, '/' + processing.id).expect(200)).body.data;
  assert.equal(paid.status, 'PAID');
  assert.equal(paid.settlement.source, event.source);
  assert.equal(paid.settlement.reference, event.settlementReference);
  assert.equal(paid.settlement.settledAt, event.settledAt);
  assert.equal((await get(authority, '/' + processing.id).expect(200)).body.data.settlement.reference, event.settlementReference);
  assert.equal((await get(noGrant, '/' + processing.id).expect(200)).body.data.settlement, undefined);
  await deliver({ ...event, settlementReference: 'conflicting-reference' }).expect(409);
  const closed = await act(paid, reviewer, 'CLOSE');
  assert.equal(closed.status, 'CLOSED');
  await deliver().expect(200);
  const exportPath = '/compensation-export?jurisdiction=fixture-cases';
  await get(owner, exportPath).expect(403);
  await get(noGrant, exportPath).expect(404);
  await get(authority, '/compensation-export?jurisdiction=other').expect(404);
  const exported = (await get(authority, exportPath).expect(200)).body.data;
  assert.equal(exported.nextCursor, null);
  assert.deepEqual(exported.items.map((row: { reference: string }) => row.reference), [closed.reference]);
  assert.deepEqual(Object.keys(exported.items[0]).sort(),
    ['approvedMinor', 'category', 'createdAt', 'currency', 'policyVersion', 'reference', 'status']);
  assert.equal(await db.caseCustodyEvent.count({ where: { operationalCaseId: closed.id, actorId: authority.id,
    action: 'EXPORT_CASE_METADATA', resourceId: exported.exportId } }), 1);

  let rejected = (await post(owner, '', { ...compensation, requestId: randomUUID(),
    details: { ...compensation.details, propertyReference: 'Asset-2' } }).expect(201)).body.data.record;
  const rejectedEvidence = (await get(owner, '/' + rejected.id).expect(200)).body.data.files[0].id;
  rejected = await act(rejected, reviewer, 'ASSIGN_REVIEWER', { subjectId: reviewer.id });
  rejected = await act(rejected, reviewer, 'OPEN_REVIEW');
  rejected = await act(rejected, reviewer, 'ASSESS_ELIGIBILITY', { ...assessment, evidenceIds: [rejectedEvidence] });
  rejected = await act(rejected, authority, 'REJECT', { authorityReference: 'Denial-2' });
  await patch(rejected, reviewer, 'CLOSE').expect(409);
  rejected = await act(rejected, owner, 'APPEAL');
  rejected = await act(rejected, reviewer, 'ASSIGN_REVIEWER', { subjectId: reviewer.id });
  await patch(rejected, reviewer, 'ASSESS_ELIGIBILITY', { ...assessment, evidenceIds: [rejectedEvidence] }).expect(409);
  rejected = await act(rejected, reviewer, 'ASSIGN_REVIEWER', { subjectId: noGrant.id });
  rejected = await act(rejected, noGrant, 'ASSESS_ELIGIBILITY', { ...assessment, evidenceIds: [rejectedEvidence] });
  await patch(rejected, authority, 'APPROVE', { ...approval, authorityReference: 'Appeal-2' }).expect(409);
  rejected = await act(rejected, reviewer, 'REJECT', { authorityReference: 'Appeal-2' });
  assert.equal(rejected.status, 'REJECTED');

  const agedLead = (await post(helper, '/sightings', { ...unlinkedInput, requestId: randomUUID(),
    description: 'Unlinked evidence to expire' }).expect(200)).body.data;
  const purgeLead = (actor: typeof owner) => api.patch(endpoint + '/sightings/' + agedLead.id).set('Authorization', actor.auth);
  await purgeLead(authority).expect(404);
  await purgeLead(reviewer).expect(409);
  await db.operationalSighting.update({ where: { id: agedLead.id }, data: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });
  assert.equal((await purgeLead(reviewer).expect(200)).body.data.status, 'EXPIRED');
  await get(reviewer, '/sightings/' + agedLead.id).expect(404);
  rejected = await act(rejected, noGrant, 'CLOSE');
  await patch(rejected, reviewer, 'PURGE').expect(409);
  await db.operationalCase.update({ where: { id: rejected.id }, data: { closedAt: new Date(Date.now() - 2 * 86_400_000) } });
  const purged = await act(rejected, reviewer, 'PURGE');
  assert.ok(purged.purgedAt);
  assert.equal(await db.caseDocument.count({ where: { operationalCaseId: rejected.id } }), 0);
  const stored = await db.operationalCase.findUniqueOrThrow({ where: { id: rejected.id } });
  assert.equal(stored.details, null);

  for (let index = 0; index < 4; index++) await processCommunication(db);
  const notices = await db.nearbyNotification.findMany({ where: {
    recipientId: owner.id, communication: { kind: { startsWith: 'PRIVATE_CASE_' } }
  }, include: { communication: true } });
  assert.ok(notices.some(notice => notice.communication?.kind === 'PRIVATE_CASE_APPROVE'));
  assert.equal(notices.filter(notice => notice.communication?.kind === 'PRIVATE_CASE_PAYMENT_SETTLED').length, 1);
  assert.ok(notices.some(notice => notice.communication?.kind === 'PRIVATE_CASE_CONFIRM_FOUND'));
  assert.ok(!JSON.stringify(notices).includes('Confidential fixture person'));
  const inbox = await api.get('/api/v1/notifications').set('Authorization', owner.auth).expect(200);
  const linked = notices.find(notice => notice.communication?.kind === 'PRIVATE_CASE_PAYMENT_SETTLED')!;
  const preview = inbox.body.data.items.find((item: { id: string }) => item.id === linked.id);
  assert.equal(preview.hasDestination, true);
  assert.equal(preview.destinationId, undefined);
  const linkedPath = '/api/v1/notifications/' + linked.id + '/destination';
  await api.get(linkedPath).expect(401);
  await api.get(linkedPath).set('Authorization', helper.auth).expect(404);
  assert.deepEqual((await api.get(linkedPath).set('Authorization', owner.auth).expect(200)).body.data,
    { kind: 'CASE', id: closed.id, caseKind: 'COMPENSATION' });
  const retired = notices.find(notice => notice.communication?.destinationId === rejected.id)!;
  await api.get('/api/v1/notifications/' + retired.id + '/destination').set('Authorization', owner.auth).expect(404);
  await db.communicationEvent.update({ where: { id: linked.communicationId! }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await api.get(linkedPath).set('Authorization', owner.auth).expect(404);
  await processCommunication(db);
  assert.equal(await db.nearbyNotification.count({ where: {
    recipientId: owner.id, communication: { kind: { startsWith: 'PRIVATE_CASE_' } }
  } }), notices.length);
  assert.ok(await db.caseCustodyEvent.count({ where: { operationalCaseId: person.id, action: 'READ_CASE_EVIDENCE' } }));

  process.env.RESQ_CASE_POLICY = JSON.stringify({ ...JSON.parse(process.env.RESQ_CASE_POLICY!), version: 'fixture-scheme-2',
    scheme: { label: 'Fixture relief scheme', fields: [{ key: 'identity_ref', label: 'Identity reference',
      format: 'REFERENCE', maxLength: 16, required: true }], documents: [{ key: 'ID', label: 'Identity scan',
      format: 'IMAGE', required: true, restricted: true }] } });
  const custom = { ...compensation, requestId: randomUUID(), details: { ...compensation.details, propertyReference: 'Asset-scheme' } };
  await post(owner, '', custom).expect(400);
  await post(owner, '', { ...custom, details: { ...custom.details, schemeFields: { identity_ref: 'invalid*ref' } } }).expect(400);
  const input = { ...custom, details: { ...custom.details, schemeFields: { identity_ref: 'PRIVATE-REF' } } };
  let scheme = (await post(owner, '', input).expect(201)).body.data.record;
  const sealed = (await db.operationalCase.findUniqueOrThrow({ where: { id: scheme.id } })).details!;
  assert.equal(Buffer.from(sealed).includes(Buffer.from('PRIVATE-REF')), false);
  await get(helper, '/' + scheme.id).expect(404);
  const documentPath = '/' + scheme.id + '/evidence';
  await post(owner, documentPath, { requestId: randomUUID(), content: 'wrong format', mediaType: 'text/plain', documentKey: 'ID' }).expect(400);
  await post(owner, documentPath, { requestId: randomUUID(), content: photo, mediaType: 'image/jpeg', documentKey: 'UNKNOWN' }).expect(400);
  scheme = await act(scheme, reviewer, 'ASSIGN_REVIEWER', { subjectId: reviewer.id });
  scheme = await act(scheme, reviewer, 'OPEN_REVIEW');
  await patch(scheme, reviewer, 'REQUEST_INFORMATION', { documentKeys: ['UNKNOWN'] }).expect(400);
  scheme = await act(scheme, reviewer, 'REQUEST_INFORMATION', { documentKeys: ['ID'] });
  const requestView = (await get(owner, '/' + scheme.id).expect(200)).body.data;
  assert.deepEqual(requestView.changes.find((row: { action: string }) => row.action === 'REQUEST_INFORMATION').requestedDocumentKeys, ['ID']);
  await patch(scheme, owner, 'RESUBMIT').expect(400);
  await post(owner, documentPath, { requestId: randomUUID(), content: 'General supporting record', mediaType: 'text/plain' }).expect(200);
  await patch(scheme, owner, 'RESUBMIT').expect(400);
  const attachment = (await post(owner, documentPath, { requestId: randomUUID(), content: photo, mediaType: 'image/jpeg', documentKey: 'ID' }).expect(200)).body.data;
  scheme = await act(scheme, owner, 'RESUBMIT');
  const ordinary = (await get(owner, '/' + scheme.id).expect(200)).body.data.files.find((document: { id: string }) => document.id !== attachment.id);
  await patch(scheme, reviewer, 'ASSESS_ELIGIBILITY', { ...assessment, evidenceIds: [ordinary.id] }).expect(400);
  scheme = await act(scheme, reviewer, 'ASSESS_ELIGIBILITY', { ...assessment, evidenceIds: [attachment.id] });
  const decisionView = (await get(authority, '/' + scheme.id).expect(200)).body.data;
  assert.equal(decisionView.details.schemeFields, undefined);
  assert.ok(!decisionView.files.some((document: { id: string }) => document.id === attachment.id));
  await get(authority, documentPath + '/' + attachment.id).expect(404);
  await get(reviewer, documentPath + '/' + attachment.id).expect(200);
  assert.equal((await get(owner, '/' + scheme.id).expect(200)).body.data.details.schemeFields.identity_ref, 'PRIVATE-REF');
  await act(scheme, authority, 'APPROVE', { ...approval, authorityReference: 'Scheme approval' });
});
