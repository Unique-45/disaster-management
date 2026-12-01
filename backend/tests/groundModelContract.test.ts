import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {assessSyntheticGround} from '../src/integrations/facultyModel.js';

test('ground inference refuses an unavailable service and a syntactically valid result for different evidence', async () => {
  const names = ['RESQ_AI_ORIGIN','RESQ_AI_SHARED_KEY','RESQ_LOCAL_DEMO','NODE_ENV'] as const;
  const prior = names.map(name=>process.env[name]);
  const input = {description:'Synthetic flood report',photos:[{position:1,sha256:'a'.repeat(64),jpeg:null}]};
  const server = createServer((req,res) => {
    assert.equal(req.url,'/v1/ground-assessment');
    assert.equal(req.headers.authorization,'Bearer ' + process.env.RESQ_AI_SHARED_KEY);
    res.setHeader('Content-Type','application/json');
    const model = {name:'Synthetic test adapter',version:'test',sha256:'0'.repeat(64)};
    const date = new Date().toISOString();
    res.end(JSON.stringify({schemaVersion:'ground-model-1/v1',model,trainingData:'SIMULATED',generatedAt:date,
      textGeneratedAt:date,features:{description:input.description},label:'uncertain',score:null,indicators:[],
      images:[{position:1,sha256:'b'.repeat(64),status:'no_image'}],imageModel:{...model,prompts:'test'},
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
    await new Promise<void>(resolve => server.close(() => resolve()));
    await assert.rejects(assessSyntheticGround(input), /did not return a valid result/);
  } finally {
    if (server.listening) await new Promise<void>(resolve=>server.close(()=>resolve()));
    names.forEach((name,i)=>{if(prior[i]===undefined) delete process.env[name]; else process.env[name]=prior[i];});
  }
});
