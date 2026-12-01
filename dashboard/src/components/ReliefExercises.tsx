'use client';

import { useState, type FormEvent } from 'react';
import CaseCustody from './CaseCustody';
import styles from './CommunityDesk.module.css';

type Case = { id: string; kind: string; reference: string; status: string; revision: number; dueAt?: string;
  area: string; unit?: string; quantity?: number; category?: string; events?: { revision: number; action: string; reference?: string }[] };
type Stock = { id: string; agency: string; area: string; unit: string; available: number; category: string; countedAt: string };
type Client = <T>(path: string, init?: RequestInit) => Promise<T>;
const base = '/relief-exercises';
const kinds = ['FOOD', 'DRINKING_WATER', 'SHELTER', 'ESSENTIAL_SUPPLIES'];
const actions: Record<string, string[]> = {
  'RELIEF/SUBMITTED': ['APPROVE_NEED', 'REJECT_NEED'], 'RELIEF/NEED_APPROVED': ['RESERVE'],
  'RELIEF/ALLOCATED': ['HANDOVER'], 'RELIEF/RECEIPT_CONFIRMED': ['RECONCILE'],
  'COMPENSATION/SUBMITTED': ['REQUEST_EVIDENCE', 'APPROVE_APPLICATION', 'REJECT_APPLICATION'],
  'COMPENSATION/APPEAL_PENDING': ['UPHOLD', 'REVERSE'],
  'RECOVERY/SUBMITTED': ['START_MILESTONE'], 'RECOVERY/IN_PROGRESS': ['SUBMIT_MILESTONE'], 'RECOVERY/CLOSURE_REVIEW': ['CLOSE_MILESTONE']
};
const label = (value: string) => value.replaceAll('_', ' ').toLowerCase();

export default function ReliefExercises({ client, admin = false }: { client: Client; admin?: boolean }) {
  const [items, setItems] = useState<Case[]>();
  const [reviewQueue, setReviewQueue] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const [stock, setStock] = useState<Stock[]>([]);
  const [selected, setSelected] = useState<Case>();
  const [action, setAction] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function perform(fn: () => Promise<void>) {
    setNotice('');
    setBusy(true);
    try { await fn(); } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Exercise service unavailable.');
    } finally { setBusy(false); }
  }

  async function load(next?: string, queue = false) {
    const params = new URLSearchParams();
    if (next) params.set('cursor', next);
    if (queue) params.set('queue', 'review');
    const result = await client<{ items: Case[]; nextCursor: string }>(base + (params.size ? '?' + params.toString() : ''));
    setItems(current => next ? [...(current ?? []), ...result.items] : result.items);
    setCursor(result.nextCursor); setReviewQueue(queue);
    if (!next) setSelected(undefined);
    if (admin && !next) setStock((await client<{ items: Stock[] }>(base + '/stock')).items);
  }

  async function open(id: string) {
    setSelected(undefined);
    setSelected(await client<Case>(base + '/' + id));
    setAction('');
  }

  function submit(event: FormEvent<HTMLFormElement>, kind: 'stock' | 'milestone' | 'decision') {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    void perform(async () => {
      if (kind === 'stock') await client(base + '/stock', { method: 'POST', body: JSON.stringify({
        ...data, synthetic: true, quantity: Number(data.quantity)
      }) });
      if (kind === 'milestone') await client(base, { method: 'POST', body: JSON.stringify({
        ...data, kind: 'RECOVERY', synthetic: true, id: crypto.randomUUID(), dueAt: new Date(String(data.dueAt)).toISOString()
      }) });
      const id = selected?.id;
      if (kind === 'decision' && id) await client(base + '/' + id, { method: 'PATCH', body: JSON.stringify({
        ...data, action, revision: selected.revision
      }) });
      await load();
      if (kind === 'decision' && id) await open(id);
      form.reset();
      setNotice('Exercise record saved.');
    });
  }

  return <section className={styles.desk} aria-label="Relief and recovery exercise">
    <div className={styles.panel}>
      <h2>{admin ? 'Relief, compensation and recovery exercise' : 'Assigned recovery milestones'}</h2>
      <p>Use synthetic references beginning with exercise-. The exercise records no payments.</p>
      <button disabled={busy} onClick={() => void perform(async () => {
        try { await load(); } catch (error) {
          setSelected(undefined); setItems(undefined); setStock([]); throw error;
        }
      })}>Refresh exercise records</button>
      {admin && <button disabled={busy} onClick={() => void perform(async () => {
        await load(undefined, true);
      })}>My review queue</button>}
      {notice && <p role="status">{notice}</p>}
    </div>
    {admin && <div className={styles.panel}>
      <h3>Resource inventory</h3>
      <form className={styles.matchForm} onSubmit={event => submit(event, 'stock')}>
        <label>Stock category<select name="category">{kinds.map(kind => <option key={kind} value={kind}>{label(kind)}</option>)}</select></label>
        <label>Exercise agency<input name="agency" required /></label>
        <label>Exercise area<input name="area" required /></label>
        <label>Exercise unit<input name="unit" required /></label>
        <label>Stock quantity<input type="number" name="quantity" min={1} max={10000} required /></label>
        <button disabled={busy}>Record stock count</button>
      </form>
      {stock.map(row => <p key={row.id}>{row.agency} · {label(row.category)} · {row.area} · {row.available} {row.unit} available · Counted {new Date(row.countedAt).toLocaleString()}</p>)}
      <h3>Recovery milestones</h3>
      <form className={styles.matchForm} onSubmit={event => submit(event, 'milestone')}>
        <label>Milestone reference<input name="reference" required /></label>
        <label>Milestone area<input name="area" required /></label>
        <label>Verified incident ID<input name="incidentId" required /></label>
        <label>Milestone due date<input type="datetime-local" name="dueAt" required /></label>
        <button disabled={busy}>Create milestone</button>
      </form>
    </div>}
    {items && <div className={styles.panel}>
      <h3>Exercise cases</h3>
      {items.length === 0 && <p>No scoped exercise cases.</p>}
      {items.map(item => <p key={item.id}><button disabled={busy} onClick={() => void perform(() => open(item.id))}>
        {item.reference} · {label(item.kind)} · {label(item.status)}
      </button></p>)}
      {cursor && <button disabled={busy} onClick={() => void perform(() => load(cursor, reviewQueue))}>Load older cases</button>}
    </div>}
    {selected && <div className={styles.panel}>
      <h3>{selected.reference}</h3>
      <p>{label(selected.status)} · {selected.area}{selected.quantity && ` · ${selected.quantity} ${selected.unit}`}</p>
      {selected.dueAt && <p>Due {new Date(selected.dueAt).toLocaleString()}{selected.status !== 'CLOSED' && Date.parse(selected.dueAt) < Date.now() && ' · Overdue'}</p>}
      <ol>{selected.events?.map(item => <li key={item.revision}>{label(item.action)}{item.reference && ' · ' + item.reference}</li>)}</ol>
      <CaseCustody key={selected.id} caseId={selected.id} kind={selected.kind} admin={admin} client={client} stock={stock} />
      {admin && actions[selected.kind + '/' + selected.status]?.length > 0 &&
        <form className={styles.matchForm} onSubmit={event => submit(event, 'decision')}>
          <label>Exercise decision<select value={action} onChange={event => setAction(event.target.value)} required>
            <option value="">Choose an action</option>
            {actions[selected.kind + '/' + selected.status].map(item => <option key={item} value={item}>{label(item)}</option>)}
          </select></label>
          {action === 'RESERVE' && <label>Resource stock<select name="stockId" required defaultValue="">
            <option value="">Choose stock</option>
            {stock.filter(s => s.category === selected.category && s.area === selected.area && s.unit === selected.unit)
              .map(s => <option key={s.id} value={s.id}>{s.agency} · {s.available} available</option>)}
          </select></label>}
          {selected.kind === 'COMPENSATION' && <label>Reason visible to applicant<input name="citizenReason" pattern="exercise-[a-z0-9-]{1,60}" required /></label>}
          <label>Decision or evidence reference<input name="reference" required /></label>
          <button disabled={busy || !action}>Record exercise decision</button>
        </form>}
    </div>}
  </section>;
}
