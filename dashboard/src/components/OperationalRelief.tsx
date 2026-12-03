'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { request, getCurrentSession } from '../lib/api';

type Policy = { jurisdictions: string[]; units: Record<string, string>; version: string };
type RecordSummary = { id: string; kind: string; title?: string; category?: string; status: string;
  quantity?: number; unit?: string; dueAt?: string; incidentId?: string; ownerId?: string; revision: number; actions: string[] };
type Timeline = { revision: number; action: string; status: string; evidence: string; actorId: string; createdAt: string };
type Stock = { id: string; category: string; unit: string; source: string; ownerId: string;
  available: number; availability: string; updatedAt: string; revision: number };
type StockEvent = { revision: number; delta: number; actorId: string; reason: string; createdAt: string };
const path = '/v1/relief';
const label = (value: string) => value.toLowerCase().replaceAll('_', ' ');

async function read<T>(suffix: string, init?: RequestInit) {
  const result = await request<T>(path + suffix, init);
  if (result.error) throw new Error(result.error);
  return result.data;
}

export default function OperationalRelief() {
  const [policy, setPolicy] = useState<Policy>();
  const [jurisdiction, setJurisdiction] = useState('');
  const [records, setRecords] = useState<RecordSummary[]>([]);
  const [next, setNext] = useState<string>();
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [record, setRecord] = useState<RecordSummary & { events: Timeline[] }>();
  const [stock, setStock] = useState<Stock & { events: StockEvent[] }>();
  const [action, setAction] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ signature: string; requestId: string }>();

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try { await work(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  }

  async function list(key: string, cursor?: string) {
    const query = new URLSearchParams({ jurisdiction: key, ...(cursor && { cursor }) });
    const result = await read<{ items: RecordSummary[]; nextCursor?: string }>('/?' + query);
    setRecords(previous => cursor ? [...previous, ...result.items] : result.items);
    setNext(result.nextCursor);
  }

  async function reload(key: string) {
    const query = new URLSearchParams({ jurisdiction: key });
    const [inventory] = await Promise.all([read<{ items: Stock[] }>('/stock?' + query), list(key)]);
    setStocks(inventory.items);
  }

  async function connect() {
    const settings = await read<Policy>('/policy');
    setPolicy(settings);
    const selected = settings.jurisdictions.includes(jurisdiction) ? jurisdiction : settings.jurisdictions[0] || '';
    setJurisdiction(selected);
    if (selected) await reload(selected);
  }

  useEffect(() => { void run(connect); }, []);

  async function mutate<T>(target: string, fields: object) {
    const signature = JSON.stringify([target, fields]);
    if (pending.current?.signature !== signature) pending.current = { signature, requestId: crypto.randomUUID() };
    const result = await read<T>(target, {
      method: 'POST', body: JSON.stringify({ ...fields, requestId: pending.current.requestId })
    });
    pending.current = undefined;
    return result;
  }

  function submit(event: FormEvent<HTMLFormElement>, work: (form: FormData) => Promise<void>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void run(work.bind(null, values));
  }

  const evidenceInput = <label>Evidence or source reference <input name="evidence" required maxLength={96} pattern="[A-Za-z0-9][A-Za-z0-9._:/\-]{2,95}" /></label>;

  return <section aria-labelledby="operational-relief-title" aria-busy={busy}>
    <h2 id="operational-relief-title">Relief and recovery operations</h2>
    {busy && <p role="status">Checking operational records…</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <button disabled={busy} onClick={() => void run(async () => {
      setRecords([]); setStocks([]); setRecord(undefined); setStock(undefined); await connect();
    })}>Refresh</button>
    {policy && !policy.jurisdictions.length && <p>No operational relief jurisdictions are assigned to this account.</p>}
    {!!policy?.jurisdictions.length && <>
      <label>Jurisdiction <select value={jurisdiction} disabled={busy} onChange={event => {
        const key = event.target.value;
        setJurisdiction(key); setRecords([]); setStocks([]); setRecord(undefined); setStock(undefined);
        void run(() => reload(key));
      }}>{policy.jurisdictions.map(key => <option key={key}>{key}</option>)}</select></label>
      <p>Policy {policy.version}</p>
      <h3>Needs and milestones</h3>
      {!records.length && <p>No records available.</p>}
      <ul>{records.map(item => <li key={item.id}>
        <button disabled={busy} onClick={() => void run(async () => {
          setAction(''); setRecord(await read('/' + item.id));
        })}>{item.title ?? label(item.category ?? item.kind)} · {label(item.status)}</button>
      </li>)}</ul>
      {next && <button disabled={busy} onClick={() => void run(() => list(jurisdiction, next))}>Load older records</button>}
      {record && <article>
        <h4>{record.title ?? label(record.category ?? record.kind)}</h4>
        <p>{label(record.kind)} · {label(record.status)}
          {record.quantity != null && <> · {record.quantity} {label(record.unit ?? '')}</>}
          {record.dueAt && <> · Due {new Date(record.dueAt).toLocaleString()}</>}</p>
        {record.incidentId && <p>Related incident {record.incidentId}</p>}
        <ol>{record.events.map(event => <li key={event.revision}>{label(event.action)} · {label(event.status)} ·
          {' '}{event.evidence} · {event.actorId} · {event.createdAt}</li>)}</ol>
        {record.actions.length > 0 && <form key={record.revision} onSubmit={event => submit(event, async form => {
          const stockId = form.get('stock');
          await mutate('/' + record.id + '/actions', { revision: record.revision, action,
            evidence: form.get('evidence'), ...(stockId && { stockId }) });
          setRecord(await read('/' + record.id));
          setAction('');
          await reload(jurisdiction);
          setMessage('Action recorded.');
        })}>
          <fieldset disabled={busy}>
            <label>Action <select value={action} onChange={event => setAction(event.target.value)} required>
              <option value="">Choose action</option>
              {record.actions.map(value => <option key={value} value={value}>{label(value)}</option>)}
            </select></label>
            {action === 'ALLOCATE' && <label>Stock <select name="stock" required>
              <option value="">Choose stock</option>
              {stocks.filter(item => item.category === record.category && item.available >= (record.quantity ?? 0))
                .map(item => <option key={item.id} value={item.id}>{item.source} · {item.available} {label(item.unit)}</option>)}
            </select></label>}
            {evidenceInput}
            <button type="submit">Record action</button>
          </fieldset>
        </form>}
      </article>}
      <h3>Resource inventory</h3>
      {!stocks.length && <p>No stock recorded.</p>}
      <ul>{stocks.map(item => <li key={item.id}>
        <button disabled={busy} onClick={() => void run(async () => setStock(await read('/stock/' + item.id)))}>
          {item.source} · {item.available} {label(item.unit)} · {label(item.category)}
        </button> · {label(item.availability)} · Owner {item.ownerId} · Updated {item.updatedAt}
      </li>)}</ul>
      {stock && <article>
        <h4>{stock.source} inventory history</h4>
        <ol>{stock.events.map(event => <li key={event.revision}>{event.delta > 0 ? '+' : ''}{event.delta} ·
          {' '}{event.reason} · {event.actorId} · {event.createdAt}</li>)}</ol>
        {stock.ownerId === getCurrentSession()?.user.id && <form key={stock.revision} onSubmit={event => submit(event, async form => {
          await mutate('/stock/' + stock.id + '/actions', {
            revision: stock.revision, delta: Number(form.get('delta')), evidence: form.get('evidence')
          });
          setStock(await read('/stock/' + stock.id));
          await reload(jurisdiction);
          setMessage('Inventory adjustment recorded.');
        })}><fieldset disabled={busy}>
          <label>Signed quantity change <input type="number" name="delta" min={-10000} max={10000} required /></label>
          {evidenceInput}<button type="submit">Adjust inventory</button>
        </fieldset></form>}
      </article>}
      <form key={jurisdiction + '-stock'} onSubmit={event => submit(event, async form => {
        await mutate('/stock', { jurisdiction, category: form.get('category'),
          quantity: Number(form.get('quantity')), source: form.get('source'), evidence: form.get('evidence') });
        await reload(jurisdiction);
        setMessage('Stock recorded.');
      })}>
        <h3>Register resources</h3>
        <fieldset disabled={busy}>
          <label>Category <select name="category">{Object.entries(policy.units).map(([key, unit]) =>
            <option key={key} value={key}>{label(key)} · {label(unit)}</option>)}</select></label>
          <label>Quantity <input name="quantity" type="number" min={1} max={10000} required /></label>
          <label>Source <input name="source" minLength={3} maxLength={100} required /></label>
          {evidenceInput}<button type="submit">Record stock</button>
        </fieldset>
      </form>
      <form key={jurisdiction + '-milestone'} onSubmit={event => submit(event, async form => {
        await mutate('/', { jurisdiction, kind: form.get('kind'), incidentId: form.get('incidentId'),
          title: form.get('title'), dueAt: new Date(String(form.get('dueAt'))).toISOString(), evidence: form.get('evidence') });
        await reload(jurisdiction);
        setMessage('Milestone recorded.');
      })}>
        <h3>Register a milestone</h3>
        <fieldset disabled={busy}>
          <label>Stage <select name="kind"><option value="RECOVERY">Recovery</option>
            <option value="REHABILITATION">Rehabilitation</option></select></label>
          <label>Verified incident ID <input name="incidentId" required /></label>
          <label>Milestone <input name="title" required maxLength={100} /></label>
          <label>Target date and time <input name="dueAt" type="datetime-local" required /></label>
          {evidenceInput}<button type="submit">Record milestone</button>
        </fieldset>
      </form>
    </>}
  </section>;
}
