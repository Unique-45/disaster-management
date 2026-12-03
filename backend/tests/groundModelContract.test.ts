import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {assessSyntheticGround, evaluateRouteExercise, weatherSourceDeadline} from '../src/integrations/facultyModel.js';
import {classifyGroundAdvisory} from '../src/services/groundAssessment.service.js';
import {triageHazardTerms} from '../src/services/emergencyTriage.service.js';

test('ground inference refuses an unavailable service and a syntactically valid result for different evidence', async () => {
  const names = ['RESQ_AI_ORIGIN','RESQ_AI_SHARED_KEY','RESQ_LOCAL_DEMO','NODE_ENV'] as const;
  const prior = names.map(name=>process.env[name]);
  const input = {description:'Synthetic flood report',photos:[{position:1,sha256:'a'.repeat(64),jpeg:null}]};
  let matching = false;
  let skew = 0;
  let captured: Record<string, unknown> = {};
  const server = createServer(async (req,res) => {
    assert.equal(req.url,'/v1/ground-assessment');
    assert.equal(req.headers.authorization,'Bearer ' + process.env.RESQ_AI_SHARED_KEY);
    res.setHeader('Content-Type','application/json');
    const model = {name:'Synthetic test adapter',version:'test',sha256:'0'.repeat(64)};
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    captured = parsed;
    const date = new Date(Date.now() + skew).toISOString();
    res.end(JSON.stringify({schemaVersion:'ground-model-1/v1',model,trainingData:'SIMULATED',generatedAt:date,
      textGeneratedAt:date,features:{description:parsed.description},label:'uncertain',score:null,indicators:[],
      images:[{position:1,sha256:(matching ? 'a' : 'b').repeat(64),status:'no_image'}],imageModel:{...model,prompts:'test'},
      textObservations:[], combinedObservations:[], consistency:'IMAGE_UNAVAILABLE',
      explanation:'Synthetic unavailable fixture',needsHumanReview:true,limitations:[]}));
  });
  try {
    delete process.env.RESQ_AI_ORIGIN;
    await assert.rejects(assessSyntheticGround(input), /unavailable/);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    Object.assign(process.env,{NODE_ENV:'test',RESQ_LOCAL_DEMO:'true',RESQ_AI_SHARED_KEY:'t'.repeat(32),
      RESQ_AI_ORIGIN:'http://127.0.0.1:'+address.port});
    await assert.rejects(assessSyntheticGround(input), /did not match/);
    matching = true;
    const sensitive = { description: 'Flood at the bridge. Send details to a@example.invalid or +91 98765 43210',
      photos: [{ ...input.photos[0], originalName: 'private.png' }], ownerId: 'fixture-private' };
    await assessSyntheticGround(sensitive);
    assert.deepEqual(captured, { description: 'Flood at the bridge. Send details to [email] or [number]', photos: input.photos });
    for (const offset of [-120_000, 120_000]) {
      skew = offset;
      await assert.rejects(assessSyntheticGround(input), /generation time/);
    }
    await new Promise<void>(resolve => server.close(() => resolve()));
    await assert.rejects(assessSyntheticGround(input), /did not return a valid result/);
  } finally {
    if (server.listening) await new Promise<void>(resolve=>server.close(()=>resolve()));
    names.forEach((name,i)=>{if(prior[i]===undefined) delete process.env[name]; else process.env[name]=prior[i];});
  }
});

test('ground advisory abstains on missing or conflicting evidence and duplicate signals', () => {
  const image = {position: 1, sha256: null, status: 'classified', quality: 'acceptable'} as const;
  const consistent = {label: 'likely_genuine', consistency: 'CONSISTENT', images: [image]} as const;
  const model = {...consistent, images: [image]};
  assert.equal(classifyGroundAdvisory(model, false), 'CORRECT');
  assert.equal(classifyGroundAdvisory(model, true), 'UNCERTAIN');
  assert.equal(classifyGroundAdvisory({...model, consistency: 'PARTIALLY_CORROBORATED'}, false), 'CORRECT');
  assert.equal(classifyGroundAdvisory({...model, label: 'uncertain', consistency: 'PARTIALLY_CORROBORATED'}, false), 'UNCERTAIN');
  assert.equal(classifyGroundAdvisory({...model, label: 'suspicious', consistency: 'PARTIALLY_CORROBORATED'}, false), 'UNCERTAIN');
  assert.equal(classifyGroundAdvisory({...model, images: []}, false), 'UNCERTAIN');
  assert.equal(classifyGroundAdvisory({...model, consistency: 'INCONSISTENT'}, false), 'UNCERTAIN');
  assert.equal(classifyGroundAdvisory({...model, label: 'suspicious', consistency: 'INCONSISTENT'}, false), 'FAKE');
});

test('the oldest verified provider timestamp controls the localized forecast deadline', () => {
  const now = new Date('2026-12-02T10:30:00Z');
  const source = { validAt: '2026-12-02T10:00:00Z', fetchedAt: '2026-12-02T10:25:00Z' };
  assert.equal(weatherSourceDeadline([source], now)?.toISOString(), '2026-12-02T11:00:00.000Z');
  assert.equal(weatherSourceDeadline([source, { ...source, validAt: '2026-12-02T09:35:00Z' }], now)?.toISOString(),
    '2026-12-02T10:35:00.000Z');
  for (const fetchedAt of [null, 'invalid', '2026-12-02T09:30:00Z', '2026-12-02T10:31:00Z']) {
    assert.equal(weatherSourceDeadline([{ ...source, fetchedAt }], now), null);
  }
  assert.equal(weatherSourceDeadline([], now), null);
});

test('the SOS model receives only supported hazard terms from the report narrative', () => {
  assert.equal(triageHazardTerms('Child trapped near 123 Private Lane, call 555-123-4567. TRAPPED and not breathing.'),
    'child trapped not breathing');
  assert.equal(triageHazardTerms('Call example@example.invalid'), '');
});

test('route exercise rejects contradictory, higher-cost and stale private recommendations', async () => {
  const names = ['RESQ_AI_ORIGIN', 'RESQ_AI_SHARED_KEY', 'RESQ_LOCAL_DEMO', 'NODE_ENV'] as const;
  const prior = names.map(name => process.env[name]);
  const path = { path: ['station', 'bridge', 'hospital'], distanceKm: 2 };
  const good = {
    chosen: 'rl', reason: 'Fixture', dataMode: 'SIMULATED', experimental: true,
    policyVersion: 'tabular-q-route-v2', graphVersion: 'five-node-demo-v1',
    baselineMethod: 'a_star', baseline: { found: true, ...path }, rlRoute: path
  };
  let response: object = good;
  const server = createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(response));
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    Object.assign(process.env, { NODE_ENV: 'test', RESQ_LOCAL_DEMO: 'true', RESQ_AI_SHARED_KEY: 't'.repeat(32),
      RESQ_AI_ORIGIN: 'http://127.0.0.1:' + address.port });
    const asOf = new Date('2026-12-02T10:00:00Z').toISOString();
    const body = { start: 'station', goal: 'hospital', blocked: [], asOf, evidenceAt: asOf };
    assert.equal((await evaluateRouteExercise(body)).chosen, 'rl');
    await assert.rejects(evaluateRouteExercise({ ...body, evidenceAt: '2026-12-02T09:44:00Z' }), /mismatched route/);
    for (const invalid of [
      { ...good, chosen: 'none' },
      { ...good, baseline: { found: false } },
      { ...good, rlRoute: { ...path, distanceKm: 3 } },
      { ...good, chosen: 'a_star', baseline: { found: false }, rlRoute: null }
    ]) {
      response = invalid;
      await assert.rejects(evaluateRouteExercise(body), /mismatched route/);
    }
    response = { ...good, chosen: 'none', baseline: { found: false }, rlRoute: null };
    assert.equal((await evaluateRouteExercise(body)).chosen, 'none');
  } finally {
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    names.forEach((name, index) => {
      if (prior[index] === undefined) delete process.env[name];
      else process.env[name] = prior[index];
    });
  }
});
