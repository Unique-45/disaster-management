'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import styles from './CommunityDesk.module.css';

type Assessment = {
  label: 'likely_genuine' | 'suspicious' | 'uncertain';
  score: number | null;
  trainingData: 'SIMULATED';
  generatedAt: string;
  model: { name: string; version: string; sha256: string };
  indicators: string[];
  intelligence?: { version: string; declaredCategory: string; mentions: string[] };
};
type GroundReport = {
  id: string;
  revision: number;
  type: string;
  description: string;
  status: string;
  observedAt: string;
  latitude: number | null;
  longitude: number | null;
  locationAccuracyM: number | null;
  incidentId: string | null;
  relatedId: string | null;
  assessment: Assessment | null;
  assessmentState: 'QUEUED' | 'PROCESSING' | 'COMPLETE' | 'FAILED';
};
type Review = { revision: number; status: string; notes: string; actorId: string; createdAt: string };
const base = '/v1/operations/ground-reports';
const assessmentLabels = { likely_genuine: 'Likely genuine', suspicious: 'Suspicious', uncertain: 'Inconclusive' };

export default function GroundReportDesk() {
  const [items, setItems] = useState<GroundReport[]>([]);
  const [selected, setSelected] = useState<GroundReport | null>(null);
  const [filter, setFilter] = useState('');
  const [image, setImage] = useState('');
  const [history, setHistory] = useState<Review[]>([]);
  const [imageStatus, setImageStatus] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const list = useCallback(async () => {
    setLoading(true);
    const result = await request<{ items: GroundReport[] }>(base + (filter ? `?status=${filter}` : ''));
    if (result.data) {
      const refreshed = result.data.items;
      setItems(refreshed);
      setSelected(previous => refreshed.find(item => item.id === previous?.id) ?? null);
    }
    setError(result.error ?? '');
    setLoading(false);
  }, [filter]);

  useEffect(() => { void list(); }, [list]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setImage('');
    setHistory([]);
    setImageStatus('Checking attachment…');
    void request<{ jpegBase64: string }>(`${base}/${selected.id}/image`).then(result => {
      if (!active) return;
      setImage(result.data?.jpegBase64 ?? '');
      setImageStatus(result.error ?? '');
    });
    void request<{ items: Review[] }>(`${base}/${selected.id}/history`).then(result => {
      if (active) setHistory(result.data?.items ?? []);
    });
    return () => { active = false; };
  }, [selected]);

  async function assess(report: GroundReport) {
    setBusy(true);
    setError('');
    const result = await request<GroundReport>(`${base}/${report.id}/assess`, { method: 'POST' });
    setBusy(false);
    if (result.error) setError(result.error);
    else await list();
  }

  async function review(event: FormEvent<HTMLFormElement>, report: GroundReport) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setMessage('');
    const result = await request<GroundReport>(`${base}/${report.id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        revision: report.revision, status: form.get('status'), notes: form.get('notes'),
        citizenReason: String(form.get('citizenReason') ?? '').trim() || undefined,
        incidentId: String(form.get('incidentId') ?? '').trim() || null,
        relatedId: String(form.get('relatedId') ?? '').trim() || null
      })
    });
    setBusy(false);
    if (result.error) setError(result.error);
    else { setMessage('Review saved.'); await list(); }
  }

  return <section className={styles.desk}>
    <div className={styles.title}><h1>Ground report review</h1><button onClick={list} disabled={loading || busy}>Refresh</button></div>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className={styles.panel}>
      <label>Status <select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="">All</option>
        {['RECEIVED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNABLE_TO_VERIFY', 'CONFIRMED_FALSE'].map(status => <option key={status}>{status}</option>)}
      </select></label>
      {loading && <p role="status">Loading reports…</p>}
      {!loading && !error && items.length === 0 && <p>No matching reports.</p>}
      <div className={styles.rows}>
        {items.map(item => <article key={item.id}>
          <div><strong>{item.type} · {item.status}</strong><p>{item.description}</p></div>
          <button onClick={() => { setImage(''); setHistory([]); setSelected(item); }}>Open report</button>
        </article>)}
      </div>
    </div>
    {selected && <div className={styles.panel} key={`${selected.id}/${selected.revision}`}>
      <h2>{selected.type} ground report</h2>
      <p>Record {selected.id} · {selected.status}</p>
      <p>Observed {new Date(selected.observedAt).toLocaleString()}</p>
      <p>{selected.latitude == null || selected.longitude == null
        ? 'Location unavailable'
        : `GPS ${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}${selected.locationAccuracyM != null ? ` · ±${selected.locationAccuracyM} m` : ''}`}</p>
      <p>{selected.description}</p>
      {image && <img width={460} style={{ maxWidth: '100%', height: 'auto' }} alt="Citizen observation attachment" src={`data:image/jpeg;base64,${image}`} />}
      {!image && imageStatus && <p>{imageStatus}</p>}
      <h3>Advisory text assessment</h3>
      {selected.assessment ? <>
        <p>{assessmentLabels[selected.assessment.label]}{selected.assessment.score != null && ` · Model score ${selected.assessment.score.toFixed(2)}`}</p>
        <p>{selected.assessment.model.name} · {selected.assessment.model.version} · {new Date(selected.assessment.generatedAt).toLocaleString()}</p>
        <p>Training data was simulated. Any image is reviewed by a person.</p>
        {selected.assessment.intelligence && <div>
          <h4>Reported indicators</h4>
          <p>{selected.assessment.intelligence.declaredCategory} · {selected.assessment.intelligence.version}</p>
          <p>{selected.assessment.intelligence.mentions.map(item => item.toLowerCase().replaceAll('_', ' ')).join(', ') || 'No supported mentions extracted.'}</p>
        </div>}
        {selected.assessment.indicators.map(indicator => <p key={indicator}>{indicator}</p>)}
      </> : <><p>{selected.assessmentState === 'PROCESSING' ? 'Text assessment in progress.' :
        selected.assessmentState === 'FAILED' ? 'Text assessment failed. Human review remains available.' : 'Text assessment queued.'}</p>
        {selected.assessmentState === 'FAILED' && <button disabled={busy} onClick={() => assess(selected)}>Requeue text assessment</button>}</>}
      <h3>Human review</h3>
      <p>Ground-report points are disabled pending policy approval. No wallet transaction has been posted for this report.</p>
      <form className={styles.matchForm} onSubmit={event => review(event, selected)}>
        <label>Decision<select name="status" defaultValue={selected.status === 'RECEIVED' ? 'VERIFIED' : selected.status}>
          <option value="VERIFIED">Verify genuine</option><option value="NEEDS_MORE_INFORMATION">Request further evidence</option><option value="REJECTED">Reject report</option>
          <option value="UNABLE_TO_VERIFY">Unable to verify</option><option value="CONFIRMED_FALSE">Confirm report as false</option>
        </select></label>
        <label>Internal evidence and decision reason<textarea name="notes" required minLength={3} maxLength={2000} /></label>
        <label>Explanation visible to the contributor (required for a false finding)<textarea name="citizenReason" minLength={3} maxLength={500} /></label>
        <label>Verified incident ID<input name="incidentId" defaultValue={selected.incidentId ?? ''} /></label>
        <label>Related report ID<input name="relatedId" defaultValue={selected.relatedId ?? ''} /></label>
        <button disabled={busy}>Save review</button>
      </form>
      <h3>Review history</h3>
      {history.length === 0 ? <p>No review recorded.</p> : <ol>
        {history.map(item => <li key={item.revision}>{item.status} · {new Date(item.createdAt).toLocaleString()} · {item.notes} · Reviewer {item.actorId}</li>)}
      </ol>}
    </div>}
  </section>;
}
