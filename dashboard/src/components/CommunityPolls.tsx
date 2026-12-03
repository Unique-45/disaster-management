'use client';

import { useEffect, useRef, useState } from 'react';
import { request } from '../lib/api';

type Poll = { id: string; title: string; purpose: string; options: string[]; status: string; closesAt: string | null };
type Detail = Poll & {
  canPublish: boolean;
  results: ([number, number] | null)[] | null;
  history: { actorId: string; action: string; reason: string; createdAt: string }[];
};

const path = '/v1/polls/manage';

export default function CommunityPolls() {
  const [scope, setScope] = useState('');
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [selected, setSelected] = useState<Detail>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<{ body: string; requestId: string }>();

  async function refresh(jurisdiction = scope) {
    const query = jurisdiction ? '?' + new URLSearchParams({ jurisdiction }) : '';
    const result = await request<{ items: Poll[]; jurisdictions: string[] }>(path + query);
    if (result.error) {
      setError(result.error);
      setPolls([]);
      setJurisdictions([]);
      setSelected(undefined);
      return;
    }
    setJurisdictions(result.data.jurisdictions);
    setScope(jurisdiction || result.data.jurisdictions[0] || '');
    setPolls(result.data.items);
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); }
    catch { setError('The poll request could not be completed. Refresh to check its status.'); }
    finally { setBusy(false); }
  }

  useEffect(() => { void run(() => refresh('')); }, []);

  async function inspect(id: string) {
    setSelected(undefined);
    const result = await request<Detail>(`${path}/${id}`);
    if (result.error) setError(result.error);
    else setSelected(result.data);
  }

  return <section aria-labelledby="poll-title" aria-busy={busy}>
    <h2 id="poll-title">Community polls</h2>
    {busy && <p role="status">Checking poll records…</p>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} onClick={() => void run(async () => {
      await refresh('');
      setSelected(undefined);
    })}>Refresh</button>
    {!busy && !error && !jurisdictions.length && <p>No polling jurisdictions are assigned to this account.</p>}
    {!!jurisdictions.length && <>
      <label>Jurisdiction <select value={scope} disabled={busy}
        onChange={event => {
          const next = event.target.value;
          setSelected(undefined);
          setReason('');
          void run(() => refresh(next));
        }}>
        {jurisdictions.map(key => <option key={key}>{key}</option>)}
      </select></label>
      <form key={scope} onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const fields = new FormData(form);
        const record = {
          jurisdiction: scope, title: String(fields.get('title')), purpose: String(fields.get('purpose')),
          options: String(fields.get('options')).split('\n').map(option => option.trim()).filter(Boolean),
          durationHours: Number(fields.get('hours'))
        };
        const body = JSON.stringify(record);
        if (pending.current?.body !== body) pending.current = { body, requestId: crypto.randomUUID() };
        const requestId = pending.current.requestId;
        void run(async () => {
          const result = await request<Poll>(path, { method: 'POST', body: JSON.stringify({ ...record, requestId }) });
          if (result.error) { setError(result.error); return; }
          pending.current = undefined;
          form.reset();
          await refresh();
          setReason('');
          await inspect(result.data.id);
        });
      }}>
        <h3>Create a draft</h3>
        <fieldset disabled={busy} style={{ display: 'grid', gap: '0.5rem' }}>
          <label>Question <input name="title" required minLength={3} maxLength={100} /></label>
          <label>Purpose and audience notice <textarea name="purpose" required minLength={10} maxLength={500} /></label>
          <label>Options, one per line <textarea name="options" required maxLength={485} rows={4} /></label>
          <label>Voting window in hours <input name="hours" type="number" min={1} max={168} required defaultValue={24} /></label>
          <button type="submit">Save draft</button>
        </fieldset>
      </form>
      <h3>Polls in this jurisdiction</h3>
      {!polls.length && <p>No poll records available.</p>}
      <ul>{polls.map(poll => <li key={poll.id}>
        <button disabled={busy} onClick={() => { setReason(''); void run(() => inspect(poll.id)); }}>{poll.title} · {poll.status}</button>
      </li>)}</ul>
    </>}
    {selected && <section aria-labelledby="poll-detail">
      <h3 id="poll-detail">{selected.title}</h3>
      <p>{selected.purpose}</p>
      <p>{selected.status}{selected.closesAt ? ' · Scheduled close ' + selected.closesAt : ''}</p>
      {selected.status === 'DRAFT' && !selected.canPublish && <p>A second authorized administrator must review and publish this draft.</p>}
      <ul>{selected.options.map((option, index) => <li key={option}>{option}
        {selected.results ? ' · ' + (selected.results[index]?.join('–') ?? 'Count withheld') : ''}</li>)}</ul>
      {['DRAFT', 'OPEN'].includes(selected.status) && <div>
        <label>Reason <input value={reason} onChange={event => setReason(event.target.value)} maxLength={500} disabled={busy} /></label>
        {(selected.status === 'OPEN' ? ['CLOSE', 'CANCEL'] : selected.canPublish ? ['OPEN', 'CANCEL'] : ['CANCEL']).map(action =>
          <button key={action} disabled={busy || reason.trim().length < 5}
            onClick={() => void run(async () => {
              const result = await request<Poll>(`${path}/${selected.id}/actions`, {
                method: 'POST', body: JSON.stringify({ action, reason })
              });
              if (result.error) { setError(result.error); return; }
              setReason('');
              await refresh();
              await inspect(selected.id);
            })}>{action === 'OPEN' ? 'Publish poll' : action === 'CLOSE' ? 'Close voting' : 'Cancel poll'}</button>)}
      </div>}
      <h4>Moderation history</h4>
      <ol>{selected.history.map((event, index) => <li key={index}>
        {event.action} · {event.reason} · {event.createdAt} · {event.actorId}
      </li>)}</ol>
    </section>}
  </section>;
}
