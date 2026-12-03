'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import GroundPenaltyReview from './GroundPenaltyReview';
import GroundRewardReview from './GroundRewardReview';
import GroundAssessmentHistory from './GroundAssessmentHistory';
import styles from './CommunityDesk.module.css';

type GroundReport = {
  id: string;
  revision: number;
  type: string;
  description: string;
  status: string;
  observedAt: string | null;
  createdAt: string;
  submittedPhotoCount: number | null;
  locationCapturedAt: string | null;
  latitude: number | null;
  longitude: number | null;
  locationAccuracyM: number | null;
  incidentId: string | null;
  relatedId: string | null;
};
type Review = { useful: boolean | null; revision: number; status: string; notes: string; actorId: string; createdAt: string };
type Photo = {
  reportId: string;
  position: number;
  sourceFormat: string;
  sourceBytes: number;
  sourceWidth: number;
  sourceHeight: number;
  sourceSha256: string;
  derivativeSha256: string;
};
type Evidence = {
  items: Photo[];
  responses: { id: string; description: string; responseToRevision: number; createdAt: string; observedAt: string | null; latitude: number | null; longitude: number | null; locationAccuracyM: number | null; locationCapturedAt: string | null; photos: Photo[] }[];
  activeReportId: string;
  evidenceComplete: boolean;
  revision: number;
};
const base = '/v1/operations/ground-reports';

function ReviewPhoto({ photo }: { photo: Photo }) {
  const [image, setImage] = useState('');
  const [message, setMessage] = useState('');
  async function fetchPhoto() {
    setMessage('Checking integrity…');
    const result = await request<{ jpegBase64: string; integrityVerified: boolean }>(
      `${base}/${photo.reportId}/photos/${photo.position}`
    );
    if (result.data?.integrityVerified === true) {
      setImage(result.data.jpegBase64);
      setMessage('Stored derivative integrity verified.');
    } else {
      setMessage(result.error ?? 'Photo integrity could not be confirmed.');
    }
  }
  return <figure>
    {image ? <img width={460} style={{ maxWidth: '100%', height: 'auto' }}
      alt={`Ground observation photograph ${photo.position}`} src={`data:image/jpeg;base64,${image}`} />
      : <button type="button" onClick={fetchPhoto}>View photograph {photo.position}</button>}
    <figcaption>
      <p>{photo.sourceFormat.toUpperCase()} · {photo.sourceBytes.toLocaleString()} bytes · {photo.sourceWidth} × {photo.sourceHeight}</p>
      <details><summary>Integrity references</summary>
        <p>Submitted file SHA-256 <code style={{ overflowWrap: 'anywhere' }}>{photo.sourceSha256}</code></p>
        <p>Stored derivative SHA-256 <code style={{ overflowWrap: 'anywhere' }}>{photo.derivativeSha256}</code></p>
      </details>
      {message && <p role="status">{message}</p>}
    </figcaption>
  </figure>;
}

export default function GroundReportDesk({ initialReportId, initialPenalty = false }:
  { initialReportId?: string; initialPenalty?: boolean } = {}) {
  const [items, setItems] = useState<GroundReport[]>([]);
  const [selected, setSelected] = useState<GroundReport | null>(null);
  const [penaltyHistoryId, setPenaltyHistoryId] = useState<string>();
  const [rewardState,setRewardState] = useState<string>();
  const [filter, setFilter] = useState('');
  const [image, setImage] = useState('');
  const [history, setHistory] = useState<Review[]>([]);
  const [imageStatus, setImageStatus] = useState('');
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const list = useCallback(async () => {
    setLoading(true);
    const result = await request<{ items: GroundReport[]; rewardState?:string }>(base + (filter ? `?status=${filter}` : ''));
    if (result.data) {
      const refreshed = result.data.items;
      setItems(refreshed);
      setRewardState(result.data.rewardState);
      setSelected(previous => refreshed.find(item => item.id === previous?.id) ??
        (previous?.id === initialReportId ? previous : null));
    }
    if (result.error) setRewardState(undefined);
    setError(result.error ?? '');
    setLoading(false);
  }, [filter, initialReportId]);

  useEffect(() => { void list(); }, [list]);
  useEffect(() => {
    if (!initialReportId) return;
    let active = true;
    void request<GroundReport>(base + '/' + initialReportId).then(result => {
      if (!active) return;
      if (result.data && result.data.id === initialReportId) {
        setSelected(result.data);
        if (initialPenalty) setPenaltyHistoryId(initialReportId);
      } else setError(result.error ?? 'The linked ground report is unavailable.');
    });
    return () => { active = false; };
  }, [initialReportId, initialPenalty]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setImage('');
    setHistory([]);
    setEvidence(null);
    setImageStatus('Checking evidence receipt…');
    void request<Evidence>(`${base}/${selected.id}/photos`).then(async result => {
      if (!active) return;
      if (!result.data || result.data.revision !== selected.revision) {
        setImageStatus(result.error ?? 'The report changed. Refresh before reviewing.');
        return;
      }
      setEvidence(result.data);
      setImageStatus('');
      if (selected.submittedPhotoCount === null) {
        const legacy = await request<{ jpegBase64: string }>(`${base}/${selected.id}/image`);
        if (active) setImage(legacy.data?.jpegBase64 ?? '');
      }
    });
    void request<{ items: Review[] }>(`${base}/${selected.id}/history`).then(result => {
      if (active) setHistory(result.data?.items ?? []);
    });
    return () => { active = false; };
  }, [selected]);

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
        useful: form.get('status') === 'VERIFIED' ? form.get('useful') === 'true' : undefined,
        rewardEvidence: form.get('status') === 'VERIFIED' && form.get('rewardEvidence') ? form.get('rewardEvidence') : undefined,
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
    {rewardState && <p>Ground-report reward issuance is {rewardState.toLowerCase()}.</p>}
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
      <p>Observed {selected.observedAt ? new Date(selected.observedAt).toLocaleString() : 'time unavailable'}</p>
      <p>Submitted {new Date(selected.createdAt).toLocaleString()}</p>
      {selected.locationCapturedAt && <p>Location captured {new Date(selected.locationCapturedAt).toLocaleString()}</p>}
      <p>{selected.latitude == null || selected.longitude == null
        ? 'Location unavailable'
        : `GPS ${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}${selected.locationAccuracyM != null ? ` · ±${selected.locationAccuracyM} m` : ''}`}</p>
      <p>{selected.description}</p>
      <h3>Photographic evidence</h3>
      {imageStatus && <p role="status">{imageStatus}</p>}
      {evidence && <>
        <p>{evidence.evidenceComplete ? 'Photograph set committed.' : 'Historical report without a complete photograph receipt.'}</p>
        <h4>Initial submission{evidence.activeReportId === selected.id ? ' · Active set' : ''}</h4>
        {evidence.items.map(photo => <ReviewPhoto key={photo.position} photo={photo} />)}
        {image && <figure>
          <img width={460} style={{ maxWidth: '100%', height: 'auto' }} alt="Historical ground observation attachment" src={`data:image/jpeg;base64,${image}`} />
          <figcaption>Historical attachment without a revision 1.4 integrity reference.</figcaption>
        </figure>}
        {evidence.responses.map(response => <section key={response.id}>
          <h4>Response to review {response.responseToRevision}{evidence.activeReportId === response.id ? ' · Active set' : ''}</h4>
          <p>{new Date(response.createdAt).toLocaleString()} · {response.description}</p>
          <p>Observed {response.observedAt ? new Date(response.observedAt).toLocaleString() : 'time unavailable'}</p>
          <p>{response.latitude == null || response.longitude == null ? 'Location unavailable' :
            `GPS ${response.latitude.toFixed(5)}, ${response.longitude.toFixed(5)}${response.locationAccuracyM == null ? '' : ' · ±' + response.locationAccuracyM + ' m'}`}</p>
          {response.locationCapturedAt && <p>Location captured {new Date(response.locationCapturedAt).toLocaleString()}</p>}
          {response.photos.map(photo => <ReviewPhoto key={photo.position} photo={photo} />)}
        </section>)}
      </>}
      {selected.status === 'CONFIRMED_FALSE' || penaltyHistoryId === selected.id
        ? <GroundPenaltyReview key={selected.id} reportId={selected.id} />
        : <button type="button" onClick={() => setPenaltyHistoryId(selected.id)}>Open penalty history</button>}
      <GroundRewardReview key={selected.id+selected.revision} reportId={selected.id} />
      <GroundAssessmentHistory key={selected.id} report={selected} />
      <form className={styles.matchForm} onSubmit={event => review(event, selected)}>
        <label>Decision<select name="status" defaultValue={selected.status === 'RECEIVED' ? 'NEEDS_MORE_INFORMATION' : selected.status}>
          <option value="VERIFIED" disabled={!evidence?.evidenceComplete}>Verify genuine</option><option value="NEEDS_MORE_INFORMATION">Request further evidence</option><option value="REJECTED">Reject report</option>
          <option value="UNABLE_TO_VERIFY">Unable to verify</option><option value="CONFIRMED_FALSE">Confirm report as false</option>
        </select></label>
        <label>Useful observation for ground intelligence <select name="useful"><option value="false">No</option><option value="true">Yes</option></select></label>
        <label>Contribution evidence for rewards<select name="rewardEvidence" defaultValue="">
          <option value="">Unassessed</option><option value="CORROBORATED_UNIQUE">Independently corroborated, timely, actionable and adds unique detail</option>
          <option value="DUPLICATE">Duplicate observation</option><option value="INSUFFICIENT">Insufficient supporting evidence</option>
        </select></label>
        <label>Internal evidence and decision reason<textarea name="notes" required minLength={3} maxLength={2000} /></label>
        <label>Explanation visible to the contributor (required for evidence requests and false findings)<textarea name="citizenReason" minLength={3} maxLength={500} /></label>
        <label>Verified incident ID<input name="incidentId" defaultValue={selected.incidentId ?? ''} /></label>
        <label>Related report ID<input name="relatedId" defaultValue={selected.relatedId ?? ''} /></label>
        <button disabled={busy || !evidence}>Save review</button>
      </form>
      <h3>Review history</h3>
      {history.length === 0 ? <p>No review recorded.</p> : <ol>
        {history.map(item => <li key={item.revision}>{item.status}{item.useful == null ? '' : item.useful ? ' · Useful observation' : ' · Not marked useful'} · {new Date(item.createdAt).toLocaleString()} · {item.notes} · Reviewer {item.actorId}</li>)}
      </ol>}
    </div>}
  </section>;
}
