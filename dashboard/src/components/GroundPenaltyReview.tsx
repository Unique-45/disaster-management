'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';

type Penalty = {
  policyActive: boolean;
  mode?: 'EXERCISE' | 'OPERATIONAL';
  revision: number;
  case: null | {
    id: string; status: string; points: number; evidenceRef: string; noticeReason: string;
    policy: { version: string }; appealDeadline?: string; authorizerId: string; finderId: string;
    events: { action: string; reason?: string; actorId?: string; createdAt: string }[];
    entries: { id: string; kind: string; points: number; originalId?: string }[];
  };
};
const display = (value: string) => value.toLowerCase().replaceAll('_', ' ');

export default function GroundPenaltyReview({ reportId }: { reportId: string }) {
  const [penalty, setPenalty] = useState<Penalty>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/v1/operations/ground-reports/' + reportId + '/penalty';
  useEffect(() => {
    let active = true;
    void request<Penalty>(path).then(result => {
      if (!active) return;
      setPenalty(result.data || undefined);
      setError(result.error ?? '');
    });
    return () => { active = false; };
  }, [path]);
  const record = penalty?.case;
  const actions = !record ? (penalty?.policyActive ? ['PROPOSE'] : [])
    : record.status === 'APPEALED' ? ['UPHOLD', 'OVERTURN']
      : ['RESPONSE_OPEN', 'UPHELD'].includes(record.status) && penalty?.policyActive ? ['POST']
        : record.status === 'POSTED' ? ['CORRECT'] : [];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !penalty) return;
    const form = new FormData(event.currentTarget);
    const action = form.get('action');
    setBusy(true);
    try {
      const result = await request<Penalty>(path, { method: 'POST', body: JSON.stringify({
        action, reason: form.get('reason'), ...(action === 'PROPOSE' && {
          revision: penalty.revision, deliberateMisuse: form.get('deliberate') === 'on',
          noticeReason: form.get('noticeReason')
        })
      }) });
      if (result.data) setPenalty(result.data);
      setError(result.error ?? '');
    } finally { setBusy(false); }
  }

  return <section>
    <h3>False-report penalty and appeal</h3>
    {error && <p role="alert">{error}</p>}
    {penalty && <p>{penalty.policyActive ? (penalty.mode === 'OPERATIONAL' ? 'Operational policy active' : 'Exercise policy active') : 'Deduction policy inactive'}</p>}
    {record && <>
      <p>Case {record.id} · {display(record.status)} · Proposed deduction {record.points} points · {record.policy.version}</p>
      <p>{record.noticeReason} · {record.evidenceRef}</p>
      {record.appealDeadline && <p>Appeal deadline {new Date(record.appealDeadline).toLocaleString()}</p>}
      <ol>{record.events.map(event => <li key={event.action}>
        {display(event.action)} · {new Date(event.createdAt).toLocaleString()} · {event.actorId} · {event.reason}
      </li>)}</ol>
      {record.entries.map(entry => <p key={entry.id}>
        {display(entry.kind)} · {entry.points} points · Transaction {entry.id}{entry.originalId && ' · Corrects ' + entry.originalId}
      </p>)}
    </>}
    {actions.length > 0 && <form key={record?.status ?? 'proposal'} onSubmit={save}>
      <label>Case action <select name="action">{actions.map(action => <option key={action} value={action}>{display(action)}</option>)}</select></label>
      {!record && <>
        <label><input name="deliberate" type="checkbox" required /> Independent evidence establishes deliberate misuse</label>
        <label>Citizen notice<textarea name="noticeReason" minLength={5} maxLength={500} required /></label>
      </>}
      <label>Decision reason<textarea name="reason" minLength={5} maxLength={500} required /></label>
      <button disabled={busy}>Record penalty action</button>
    </form>}
  </section>;
}
