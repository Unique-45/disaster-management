'use client';

import { useEffect, useState } from 'react';
import { request } from '../lib/api';

type Model = {name:string; version:string; sha256:string|null; prompts?:string};
type Assessment = {
  schemaVersion?: string; submissionId?:string; photoSetId?:string; evidenceRevision?:number;
  intelligence?:{declaredCategory:string;version:string;mentions:string[]};
  classification?: 'CORRECT' | 'FAKE' | 'UNCERTAIN'; classificationVersion?: string;
  generatedAt:string; label:string; score:number|null; model:Model; indicators:string[];
  textObservations?:string[]; consistency?:string; explanation?:string; imageModel?:Model;
  combinedObservations?:{condition:string; mentionedInText:boolean; photoPositions:number[]}[]; duplicateIndicators?:string[]; limitations?:string[]; trainingData:string;
  images?:{position:number; sha256:string|null; status:string; quality?:string; problems?:string[];
    condition?:string; topPrompt?:string; score?:number; reason?:string}[];
};
type Run = {id:string; reportId:string; generation:number; attempt:number; createdAt:string; outcome:string; result:Assessment|null};
type History = {submissionId:string; evidenceRevision:number; generation:number; state:string; items:Run[]; next:string|null};

function ModelDetails({model}: {model:Model}) {
  return <p>{model.name} · {model.version}{model.prompts && ` · ${model.prompts}`}
    {model.sha256 && <> · SHA-256 <code style={{overflowWrap:'anywhere'}}>{model.sha256}</code></>}</p>;
}

function Findings({run}: {run:Run}) {
  const result = run.result;
  if (!result) return <p>Inference did not finish. Human review remains available.</p>;
  return <>
    <p>Model result time {new Date(result.generatedAt).toLocaleString()} · {result.schemaVersion ?? 'Historical text assessment'}</p>
    {result.classification && <p>Advisory classification · {result.classification.toLowerCase()} · {result.classificationVersion}</p>}
    <p>Text classification · {result.label} {result.score != null && ` · Text score ${result.score}`}</p>
    <p>{result.indicators?.join(' · ')} · Training data {result.trainingData}</p>
    {result.intelligence && <p>Declared {result.intelligence.declaredCategory} · {result.intelligence.version} · {result.intelligence.mentions.join(', ') || 'No supported mentions'}</p>}
    {result.model && <ModelDetails model={result.model}/>}
    {result.schemaVersion && <>
      <p>Evidence revision {result.evidenceRevision} · Submission {result.submissionId} · Photo set {result.photoSetId}</p>
      <p>Text mentions · {result.textObservations?.join(', ') || 'No supported condition detected'}</p>
      {result.images?.map(image => <section key={image.position}>
        <h5>Photograph {image.position} · {image.status}</h5>
        {image.topPrompt && <p>{image.topPrompt} · Relative prompt score {image.score?.toFixed(3)} · {image.condition}</p>}
        <p>Image quality · {image.quality ?? 'Unavailable'} {image.problems?.join(', ')} {image.reason}</p>
        {image.sha256 && <code style={{overflowWrap:'anywhere'}}>{image.sha256}</code>}
      </section>)}
      <h5>Combined observations</h5>
      {result.combinedObservations?.length ? result.combinedObservations.map(o => <p key={o.condition}>
        {o.condition} · {[...(o.mentionedInText ? ['Citizen text'] : []),...o.photoPositions.map(n=>'Photo '+n)].join(', ')}
      </p>) : <p>No supported combined observations.</p>}
      {result.imageModel && <ModelDetails model={result.imageModel}/>}
      <p>{result.consistency} · {result.explanation}</p>
      <p>{result.duplicateIndicators?.join(' ') || 'No exact repeated file identified in the available evidence.'}</p>
      {result.limitations?.map(line => <p key={line}>{line}</p>)}
      <p>Independent human review required.</p>
    </>}
  </>;
}

export default function GroundAssessmentHistory({report}: {report:{id:string}}) {
  const [history,setHistory] = useState<History|null>(null);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [refresh,setRefresh] = useState(0);
  const path = '/v1/operations/ground-reports/' + report.id;
  useEffect(() => {
    let current = true;
    setHistory(null);
    void request<History>(path+'/assessments').then(response => {
      if (!current) return;
      if (response.data && Array.isArray(response.data.items)) setHistory(response.data);
      setMessage(response.error ?? '');
    });
    return () => {current=false;};
  },[report,path,refresh]);
  async function reassess() {
    if (!history) return;
    setBusy(true);
    const result = await request(path+'/assess',{method:'POST',body:JSON.stringify({
      generation:history.generation,submissionId:history.submissionId
    })});
    setBusy(false);
    if (result.error) setMessage(result.error);
    else setRefresh(n=>n+1);
  }
  async function older() {
    if (!history?.next) return;
    setBusy(true);
    const result = await request<History>(path+'/assessments?before='+encodeURIComponent(history.next));
    setBusy(false);
    if (result.data) setHistory({...history,items:[...history.items,...result.data.items],next:result.data.next});
    else setMessage(result.error ?? 'Older assessments unavailable.');
  }
  return <section>
    <h3>Model 1 assessment history</h3>
    {message && <p role="status">{message}</p>}
    {history && <>
      <p>Current evidence revision {history.evidenceRevision} · {history.state}</p>
      <button type="button" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Refresh assessments</button>
      {['COMPLETE','FAILED'].includes(history.state) &&
        <button type="button" disabled={busy} onClick={reassess}>Request reassessment</button>}
      {history.items.map((run,i)=><details key={run.id} open={i===0}>
        <summary>{run.outcome} · {new Date(run.createdAt).toLocaleString()} · Run {run.generation}, attempt {run.attempt}</summary>
        <p>Assessment {run.id} · Submission {run.reportId}</p>
        <Findings run={run}/>
      </details>)}
      {history.next && <button type="button" disabled={busy} onClick={older}>Older assessments</button>}
    </>}
  </section>;
}
