'use client';

import { useState } from 'react';

type Client = <T>(path: string, init?: RequestInit) => Promise<T>;
type Grant = { id: string; subjectId: string; duty: string; purpose: string; expiresAt: string; revokedAt?: string };
type Document = { id: string; category: string; version: number };
type Audit = { id: string; action: string; actorId: string; createdAt: string; resourceId?: string };

export default function CaseCustody({ client, caseId, kind, admin, stock }: {
  client: Client; caseId: string; kind: string; admin: boolean; stock: { id: string; agency: string }[];
}) {
  const path = '/relief-exercises/' + caseId + '/custody';
  const [duty, setDuty] = useState('REVIEWER');
  const [grants, setGrants] = useState<Grant[]>([]);
  const [history, setHistory] = useState<Audit[]>([]);
  const [docs, setDocs] = useState<Document[]>([]);
  const [preview, setPreview] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(work: () => Promise<void>) {
    setBusy(true); setPreview(''); setNotice('');
    try { await work(); }
    catch (e) { setDocs([]); setNotice(e instanceof Error ? e.message : 'Case access unavailable.'); }
    finally { setBusy(false); }
  }
  async function refresh() {
    const data = await client<{ grants: Grant[]; history: Audit[] }>(path + '/grants');
    setGrants(data.grants); setHistory(data.history);
  }
  async function documents() {
    const data = await client<{ items: Document[] }>(path + '/documents');
    setDocs(data.items);
    if (!data.items.length) setNotice('No documents available for this assignment.');
    return data.items;
  }
  const post = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) });
  return <fieldset disabled={busy}>
    <legend>Case evidence</legend>
    {admin && <>
      <form onSubmit={e => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget));
        void run(async () => {
          await client(path + '/grants', post({ ...values, duty, expiresAt: new Date(String(values.expiresAt)).toISOString() }));
          await refresh(); setNotice('Case assignment saved.');
        });
      }}>
        <label>Duty<select value={duty} onChange={e => setDuty(e.target.value)}>
          <option value="REVIEWER">Independent reviewer</option>{kind === 'RELIEF' && <option value="CUSTODIAN">Stock custodian</option>}
        </select></label>
        <label>Assignee account ID<input required name="subjectId" /></label>
        <label>Exercise purpose<input required name="purpose" pattern="exercise-[a-z0-9-]{1,60}" /></label>
        <label>Expires at<input required name="expiresAt" type="datetime-local" /></label>
        {duty === 'CUSTODIAN' && <label>Stock<select required name="stockId">{stock.map(s => <option key={s.id} value={s.id}>{s.agency} · {s.id}</option>)}</select></label>}
        <button>Assign to case</button>
      </form>
      <button type="button" onClick={() => void run(refresh)}>Show assignments and access history</button>
      {grants.map(g => <p key={g.id}>{g.duty} · {g.subjectId} · {g.purpose} · {g.revokedAt ? 'Revoked' : Date.parse(g.expiresAt) <= Date.now() ? 'Expired' : 'Expires'} {new Date(g.expiresAt).toLocaleString()}
        {!g.revokedAt && <button onClick={() => void run(async () => { await client(path + '/grants/' + g.id + '/revoke', post({})); await refresh(); })}>Revoke</button>}</p>)}
      {history.map(row => <p key={row.id}>{new Date(row.createdAt).toLocaleString()} · {row.action} · {row.actorId} {row.resourceId}</p>)}
      {kind !== 'COMPENSATION' && <form onSubmit={e => {
        e.preventDefault();
        const file = new FormData(e.currentTarget).get('document') as File;
        void run(async () => {
          if (!file.size || file.size > 8192) throw new Error('Choose an exercise text document up to 8 KiB.');
          const category = kind === 'RECOVERY' ? 'TEAM_MILESTONE' : 'HANDOVER';
          const previousVersion = docs.find(d => d.category === category)?.version ?? 0;
          await client(path + '/documents', post({ category, mediaType: 'text/plain', content: await file.text(), previousVersion }));
          await documents(); setNotice('Exercise evidence received.');
        });
      }}>
        <label>{kind === 'RECOVERY' ? 'Assigned-team milestone evidence' : 'Handover evidence'}<input name="document" type="file" accept="text/plain,.txt" required /></label>
        <button>Upload exercise text</button>
      </form>}
    </>}
    <button onClick={() => void run(documentsList)}>List permitted documents</button>
    {docs.map(d => <p key={d.id}>{d.category} · version {d.version} <button onClick={() => void run(async () => {
      const result = await client<{ content: string }>(path + '/documents/' + d.id);
      setPreview(result.content);
    })}>Preview</button> <button onClick={() => void run(async () => {
      const result = await client<{ content: string }>(path + '/documents/' + d.id);
      const url = URL.createObjectURL(new Blob([result.content], { type: 'text/plain' }));
      const link = document.createElement('a'); link.href = url; link.download = d.category + '-v' + d.version + '.txt'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    })}>Download</button></p>)}
    {preview && <pre>{preview}</pre>}
    {notice && <p role="status">{notice}</p>}
  </fieldset>;
  async function documentsList() { await documents(); }
}
