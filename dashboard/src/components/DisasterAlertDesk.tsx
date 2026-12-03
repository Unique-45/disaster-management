'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import styles from './CommunityDesk.module.css';

type Status = 'DRAFT' | 'PUBLISHED' | 'RESOLVED' | 'CANCELLED' | 'EXPIRED';
type Action = 'PUBLISH' | 'RESOLVE' | 'CANCEL' | 'EXPIRE';
type Alert = {
  id: string;
  revision: number;
  status: Status;
  displayStatus: Status;
  title: string;
  description: string;
  type: string;
  area: string;
  severity: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  expiresAt: string;
  publishedAt: string | null;
  isDemo: boolean;
};
type Change = { revision: number; status: Status; createdAt: string; actorId: string };
const base = '/v1/operations/disaster-alerts';
const categories = ['FLOOD', 'FIRE', 'EARTHQUAKE', 'LANDSLIDE', 'ROAD_BLOCKAGE', 'MEDICAL', 'OTHER'];

function localDateInput(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function DisasterAlertDesk() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [editing, setEditing] = useState<Alert | null>(null);
  const [history, setHistory] = useState<{ title: string; items: Change[] } | null>(null);
  const [pending, setPending] = useState<{ alert: Alert; action: Action } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    const result = await request<{ items: Alert[] }>(base);
    setError(result.error ?? '');
    if (result.data) setAlerts(result.data.items);
    setLoading(false);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const content = {
      type: data.get('type'), title: data.get('title'), description: data.get('description'),
      severity: data.get('severity'), area: data.get('area'),
      latitude: Number(data.get('latitude')), longitude: Number(data.get('longitude')),
      radiusKm: Number(data.get('radiusKm')),
      expiresAt: new Date(String(data.get('expiresAt'))).toISOString()
    };
    setBusy(true);
    setError('');
    setNotice('');
    const result = await request(editing ? `${base}/${editing.id}` : base, {
      method: editing ? 'PATCH' : 'POST',
      body: JSON.stringify(editing ? { action: 'EDIT', revision: editing.revision, content } : content)
    });
    setBusy(false);
    if (result.error) { setError(result.error); return; }
    form.reset();
    setEditing(null);
    setNotice(editing ? 'Alert updated.' : 'Draft created.');
    await refresh();
  }

  async function change(alert: Alert, action: Action) {
    setBusy(true);
    setError('');
    setNotice('');
    const result = await request(`${base}/${alert.id}`, {
      method: 'PATCH', body: JSON.stringify({ action, revision: alert.revision })
    });
    setBusy(false);
    setPending(null);
    if (result.error) { setError(result.error); return; }
    if (editing?.id === alert.id) setEditing(null);
    setNotice('Alert status updated.');
    await refresh();
  }

  async function showHistory(alert: Alert) {
    const result = await request<{ items: Change[] }>(`${base}/${alert.id}/history`);
    if (result.data) setHistory({ title: alert.title, items: result.data.items });
    else setError(result.error ?? 'Could not load history.');
  }

  return <section className={styles.desk}>
    <div className={styles.title}><h1>Disaster alerts</h1><button disabled={loading || busy} onClick={refresh}>Refresh</button></div>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <div className={styles.panel}>
      <h2>{editing ? 'Edit alert' : 'Create alert draft'}</h2>
      <form key={editing?.id ?? 'draft'} className={styles.matchForm} onSubmit={save}>
        <label>Title<input name="title" required minLength={3} maxLength={140} defaultValue={editing?.title} /></label>
        <label>Description<textarea name="description" required minLength={10} maxLength={3000} defaultValue={editing?.description} /></label>
        <label>Incident type<select name="type" defaultValue={editing?.type ?? 'FLOOD'}>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Severity<select name="severity" defaultValue={editing?.severity ?? 'HIGH'}>{['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map(item => <option key={item}>{item}</option>)}</select></label>
        <label>Affected area<input name="area" required maxLength={140} defaultValue={editing?.area} /></label>
        <label>Latitude<input name="latitude" required type="number" step="any" min="-90" max="90" defaultValue={editing?.latitude} /></label>
        <label>Longitude<input name="longitude" required type="number" step="any" min="-180" max="180" defaultValue={editing?.longitude} /></label>
        <label>Radius (km)<input name="radiusKm" required type="number" step="any" min="0.1" max="50" defaultValue={editing?.radiusKm} /></label>
        <label>Expiry (local time)<input name="expiresAt" type="datetime-local" required defaultValue={localDateInput(editing?.expiresAt)} /></label>
        <button disabled={busy}>{editing ? 'Save changes' : 'Save draft'}</button>
        {editing && <button type="button" onClick={() => setEditing(null)}>Stop editing</button>}
      </form>
    </div>
    {pending && <div className={styles.panel} role="alert">
      <p>{pending.action} “{pending.alert.title}”?</p>
      <button disabled={busy} onClick={() => change(pending.alert, pending.action)}>Confirm action</button>
      <button disabled={busy} onClick={() => setPending(null)}>Back</button>
    </div>}
    <div className={styles.panel}>
      {loading && <p role="status">Loading alerts…</p>}
      {!loading && !error && alerts.length === 0 && <p>No alerts recorded.</p>}
      <div className={styles.rows}>{alerts.map(alert => <article key={alert.id}>
        <div>
          <strong>{alert.title}</strong>
          <p>{alert.isDemo ? 'Exercise · ' : ''}{alert.type} · {alert.severity} · {alert.displayStatus} · Revision {alert.revision}</p>
          <p>{alert.area} · Expires {new Date(alert.expiresAt).toLocaleString()}</p>
        </div>
        <div>
          {['DRAFT', 'PUBLISHED'].includes(alert.displayStatus) && <button disabled={busy} onClick={() => setEditing(alert)}>Edit</button>}
          {alert.displayStatus === 'DRAFT' && <button disabled={busy} onClick={() => setPending({ alert, action: 'PUBLISH' })}>Publish</button>}
          {alert.displayStatus === 'PUBLISHED' && <button disabled={busy} onClick={() => setPending({ alert, action: 'RESOLVE' })}>Resolve</button>}
          {alert.status === 'PUBLISHED' && <button disabled={busy} onClick={() => setPending({ alert, action: 'EXPIRE' })}>Expire</button>}
          {['DRAFT', 'PUBLISHED'].includes(alert.displayStatus) && <button disabled={busy} onClick={() => setPending({ alert, action: 'CANCEL' })}>Cancel alert</button>}
          <button onClick={() => showHistory(alert)}>History</button>
        </div>
      </article>)}</div>
    </div>
    {history && <div className={styles.panel}>
      <h2>History for {history.title}</h2>
      <button onClick={() => setHistory(null)}>Close history</button>
      <ul>{history.items.map(item => <li key={item.revision}>Revision {item.revision} · {item.status} · {new Date(item.createdAt).toLocaleString()} · {item.actorId}</li>)}</ul>
    </div>}
  </section>;
}
