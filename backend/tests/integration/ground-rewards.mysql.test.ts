import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { groundReward } from '../../src/services/groundReward.service.js';
import { processCommunication } from '../../src/services/communication.service.js';

test(
  'FR-WAL-15 gated lifecycle, shared wallet, UTC contention, atomic outbox and corrections',
  { skip: process.env.RUN_GROUND_REWARD_EXERCISE !== 'true', timeout: 90000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL!);
    const socket = url.searchParams.get('socket') ?? '';
    assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
    assert.equal(url.hostname, 'localhost');
    assert.equal(url.pathname, '/resq_faculty_demo');
    assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
    assert.equal(process.env.COMMUNICATION_ENABLED, 'true');
    const dir = dirname(socket);
    const db = new PrismaClient();
    t.after(() => db.$disconnect());
    const [server] = await db.$queryRaw<
      { data: string; offline: bigint }[]
    >`SELECT @@datadir AS data, @@skip_networking AS offline`;
    assert.equal(Number(server.offline), 1);
    assert.equal(await realpath(server.data), await realpath(join(dir, 'data')));
    assert.equal(
      await db.groundRewardPolicyChange.count(),
      1,
      'Requires a fresh disabled disposable fixture.'
    );
    const passwords = JSON.parse(await readFile(join(dir, 'accounts.json'), 'utf8'));
    const api = request(createApp({ prismaClient: db }));
    const root = '/api/v1';
    async function login(key: string, surface: string) {
      const result = await api
        .post(root + '/auth/login')
        .send({ email: key + '@resq-demo.invalid', password: passwords[key], surface })
        .expect(200);
      return 'Bearer ' + result.body.data.token;
    }
    const [admin, reviewer, helper, citizen, operator] = await Promise.all([
      login('admin', 'admin'),
      login('reviewer', 'admin'),
      login('helper', 'citizen'),
      login('citizen', 'citizen'),
      login('operator', 'admin'),
    ]);
    const adminId = (
      await db.user.findFirstOrThrow({ where: { credential: { emailAddress: 'admin@resq-demo.invalid' } } })
    ).id;
    const reviewerId = (
      await db.user.findFirstOrThrow({
        where: { credential: { emailAddress: 'reviewer@resq-demo.invalid' } },
      })
    ).id;
    const get = (path: string, auth: string) => api.get(root + path).set('Authorization', auth);
    const post = (path: string, auth: string, data: object) =>
      api
        .post(root + path)
        .set('Authorization', auth)
        .send(data);
    const path = (id: string) => '/operations/ground-reports/' + id;
    let ordinal = 0;
    async function submit(who = helper) {
      const image = await sharp({
        create: { width: 64, height: 64, channels: 3, background: { r: ++ordinal, g: 20, b: 30 } },
      })
        .jpeg()
        .toBuffer();
      const response = await post('/ground-reports', who, {
        type: 'FLOOD',
        clientSubmissionId: randomUUID(),
        description: 'Fixture field observation number ' + ordinal,
        imagesBase64: [image.toString('base64')],
      }).expect(201);
      return String(response.body.data.id);
    }
    async function review(id: string, status = 'VERIFIED', revision = 1, evidence = 'CORROBORATED_UNIQUE') {
      if (status === 'VERIFIED') {
        await get(path(id) + '/photos/1', admin).expect(200);
        await get(path(id) + '/assessments', admin).expect(200);
      }
      return api
        .patch(root + path(id) + '/review')
        .set('Authorization', admin)
        .send({
          revision,
          status,
          useful: status === 'VERIFIED',
          rewardEvidence: evidence,
          notes: 'Independent synthetic field corroboration.',
          citizenReason: 'Synthetic observation reviewed.',
          incidentId: null,
          relatedId: null,
        })
        .expect(200);
    }
    const decision = (revision: number, action: 'CREDIT' | 'REVERSE' = 'CREDIT') => ({
      revision,
      action,
      reason: 'Private fixture rationale',
      citizenReason: 'Reviewed contribution decision.',
    });
    const credit = (id: string, revision = 2) => post(path(id) + '/reward', reviewer, decision(revision));
    const original = await submit();
    await review(original);
    const disabled = (await get(path(original) + '/reward', admin).expect(200)).body.data;
    assert.equal(disabled.state, 'DISABLED');
    assert.equal(disabled.eligibility, 'ELIGIBLE');
    await credit(original).expect(409);
    assert.equal(await db.communityReward.count(), 0);

    // Explicit authorization in this disposable test only. No API or launcher provisions these records.
    const [{ now }] = await db.$queryRaw<{ now: Date }[]>`SELECT UTC_TIMESTAMP(3) AS now`;
    await db.groundRewardPolicyChange.create({
      data: {
        version: 'ground-v1',
        state: 'ACTIVE',
        authority: 'Synthetic test owner',
        approvalRef: 'Task 12C authorized disposable exercise',
        termsRef: 'fixture terms',
        appealRef: 'fixture appeal',
        reconciliationRef: 'fixture reconciliation',
        effectiveAt: now,
      },
    });
    try {
      await credit(original).expect(409);
      const id = await submit();
      await db.groundReport.update({ where: { id }, data: { assessment: { label: 'suspicious' } } });
      await credit(id, 1).expect(409);
      for (const [i, status] of [
        'NEEDS_MORE_INFORMATION',
        'UNABLE_TO_VERIFY',
        'REJECTED',
        'CONFIRMED_FALSE',
      ].entries()) {
        await review(id, status, i + 1);
        await credit(id, i + 2).expect(409);
      }
      await review(id, 'VERIFIED', 5, 'DUPLICATE');
      await credit(id, 6).expect(409);
      await review(id, 'VERIFIED', 6, 'INSUFFICIENT');
      await credit(id, 7).expect(409);
      const transition = await Promise.all([review(id, 'VERIFIED', 7), credit(id, 8)]);
      assert.ok([200, 409].includes(transition[1].status));
      const parallel = await Promise.all([credit(id, 8), credit(id, 8)]);
      assert.ok(parallel.every((r) => r.status === 200));
      const entry = parallel[0].body.data.entries[0];
      assert.equal(entry.id, parallel[1].body.data.entries[0].id);
      assert.equal(entry.points, 5);
      assert.equal(entry.reviewRevision, 8);
      assert.equal(entry.reviewerId, reviewerId);
      assert.equal((await get(path(id) + '/reward', admin)).body.data.review.actorId, adminId);
      await post(path(id) + '/assess', admin, {}).expect(202);
      await review(id, 'VERIFIED', 8);
      await credit(id, 9).expect(200);
      const saved = await db.communityReward.findUniqueOrThrow({ where: { id: entry.id } });
      await assert.rejects(db.communityReward.create({ data: { ...saved, id: randomUUID() } }));
      await assert.rejects(db.communityReward.update({ where: { id: entry.id }, data: { points: 10 } }));
      await post(path(id) + '/reward', reviewer, decision(9, 'REVERSE')).expect(403);
      await post(path(id) + '/reward', helper, decision(9, 'REVERSE')).expect(403);
      await get(path(id) + '/reward', operator).expect(403);
      await get('/ground-reports/' + id + '/reward', citizen).expect(404);
      const owner = (await get('/ground-reports/' + id + '/reward', helper).expect(200)).body.data;
      assert.equal(owner.entries[0].reviewerId, undefined);
      assert.equal(owner.entries[0].reason, undefined);
      const reverse = () => post(path(id) + '/reward', admin, decision(9, 'REVERSE')).expect(200);
      await Promise.all([reverse(), reverse()]);
      assert.deepEqual(await db.communityReward.findUniqueOrThrow({ where: { id: entry.id } }), saved);
      assert.equal(await db.communityReward.count({ where: { originalId: entry.id } }), 1);
      const more = [];
      for (let i = 0; i < 3; i++) {
        const next = await submit();
        await review(next);
        more.push(next);
      }
      const capped = await Promise.all(more.map((next) => credit(next)));
      assert.deepEqual(capped.map((r) => r.body.data.reason).sort(), ['CREDITED', 'CREDITED', 'DAILY_CAP']);
      const denied = more[capped.findIndex((r) => r.body.data.reason === 'DAILY_CAP')];
      assert.equal((await get(path(denied) + '/reward', admin)).body.data.capReached, true);
      assert.equal((await get('/community/rewards', helper)).body.data.availablePoints, 10);
      const other = await submit(citizen);
      await review(other);
      await processCommunication(db);
      // Force failure after ledger INSERT, during creation of the transactional outbox event.
      await db.$executeRawUnsafe(
        "ALTER TABLE communication_events ADD CONSTRAINT fixture_block_reward_notice CHECK(kind <> 'GROUND_REWARD_CREDITED' OR processedAt IS NOT NULL)"
      );
      try {
        const failed = await credit(other);
        assert.ok(failed.status >= 500);
        assert.equal(await db.communityReward.count({ where: { groundReportId: other } }), 0);
      } finally {
        await db.$executeRawUnsafe('ALTER TABLE communication_events DROP CHECK fixture_block_reward_notice');
      }
      await credit(other).expect(200);
      const wallet = (await get('/community/rewards', citizen)).body.data;
      assert.equal(wallet.availablePoints, 5);
      assert.equal(wallet.items.length, 1);
      assert.equal(wallet.items[0].groundReportId, other);
      assert.equal(wallet.items[0].match, null);
      await get('/community/rewards?cursor=' + entry.id, citizen).expect(404);
      await processCommunication(db);
      await processCommunication(db);
      assert.equal(await db.communicationEvent.count({ where: { kind: 'GROUND_REWARD_CREDITED' } }), 4);
      assert.equal(await db.communicationEvent.count({ where: { kind: 'GROUND_REWARD_REVERSED' } }), 1);
      assert.equal(
        await db.nearbyNotification.count({ where: { communication: { kind: 'GROUND_REWARD_CREDITED' } } }),
        4
      );
      const fresh = await submit();
      await review(fresh);
      const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) / 1000;
      const at = (report: string, seconds: number) =>
        db.$transaction(
          async (tx) => {
            await tx.$executeRawUnsafe('SET timestamp = ' + seconds);
            try {
              return await groundReward(tx, report, reviewerId, { decision: decision(2) });
            } finally {
              await tx.$executeRawUnsafe('SET timestamp = DEFAULT');
            }
          },
          { isolationLevel: 'ReadCommitted' }
        );
      assert.equal((await at(denied, midnight - 1)).reason, 'DAILY_CAP');
      assert.equal((await at(denied, midnight)).reason, 'DAILY_CAP');
      const tomorrow = await at(fresh, midnight);
      assert.equal(tomorrow.reason, 'CREDITED');
      assert.equal(tomorrow.used, 1);
      assert.equal(tomorrow.entries[0].createdAt.getTime(), midnight * 1000);
      const combined = (await get('/community/rewards', helper)).body.data;
      assert.equal(combined.lifetimeEarned, 20);
      assert.equal(combined.reversed, 5);
      assert.equal(combined.availablePoints, 15);
      assert.equal(combined.verifiedContributions, 3);
      assert.equal(
        combined.items.reduce((sum: number, r: { points: number }) => sum + r.points, 0),
        15
      );

      const listing = async (kind: string, auth: string) =>
        (
          await post('/community/listings', auth, {
            kind,
            category: 'DRINKING_WATER',
            area: 'Fixture ward',
            quantity: 2,
            clientSubmissionId: randomUUID(),
            description: 'Synthetic drinking water contribution.',
          }).expect(201)
        ).body.data.id;
      const match = (
        await post('/community/matches', admin, {
          requestId: await listing('REQUEST', citizen),
          offerId: await listing('OFFER', helper),
        }).expect(201)
      ).body.data.id;
      for (const [user, action] of [
        [helper, 'ACCEPT'],
        [helper, 'START'],
        [helper, 'SUBMIT_COMPLETION'],
        [citizen, 'CONFIRM_FULFILLMENT'],
        [admin, 'VERIFY'],
      ]) {
        await post('/community/matches/' + match + '/actions', user, {
          action,
          reason: 'Reviewed fixture evidence.',
          citizenReason: 'Water delivery confirmed.',
        }).expect(200);
      }
      const mixed = (await get('/community/rewards', helper).expect(200)).body.data;
      assert.equal(mixed.availablePoints, 40);
      assert.ok(mixed.items.some((row: { matchId: string }) => row.matchId === match));
      await post('/community/rewards/' + match + '/reverse', reviewer, {
        reason: 'Independent exercise correction.',
      }).expect(200);
      const corrected = (await get('/community/rewards', helper).expect(200)).body.data;
      assert.equal(corrected.availablePoints, 15);
      assert.equal(corrected.reversed, 30);
      assert.deepEqual(
        new Set(corrected.items.map((row: { kind: string }) => row.kind)),
        new Set(['CREDIT', 'REVERSAL', 'GROUND_CREDIT', 'GROUND_REVERSAL'])
      );
    } finally {
      await db.groundRewardPolicyChange.create({
        data: {
          state: 'DISABLED',
          version: 'ground-v1',
          authority: 'End of isolated exercise',
          effectiveAt: new Date(),
        },
      });
    }
  }
);
