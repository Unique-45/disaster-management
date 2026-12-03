'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import styles from './CommunityDesk.module.css';

type Listing = {
  linkedEmergency?: boolean;
  incidentId?: string | null;
  id: string; kind: string; category: string; description: string; area: string; quantity: number | null;
  status: string; requestMatch: { id: string } | null; offerMatch: { id: string } | null;
};
type Transaction = {
  id: string; matchId: string | null; groundReportId?:string; originalId?:string; kind: string; points: number; policy: string; reason?: string; createdAt: string;
  match: { incidentId?: string | null; offer: { category: string } } | null;
};
type Rewards = { items: Transaction[]; nextCursor?: string; availablePoints: number; verifiedContributions: number };
const label = (value: string) => value.replaceAll('_', ' ').toLowerCase();

export default function CommunityDesk({ initialMatchId }: { initialMatchId?: string } = {}) {
  const [list, setList] = useState<Listing[]>([]);
  const [rewards, setRewards] = useState<Rewards>();
  const [history, setHistory] = useState<{ status: string; actorId?: string; reason?: string; createdAt: string; id: string; locationEvidence?: { meters: number; accuracyMeters: number } }[]>();
  const [requestId, setRequestId] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [review, setReview] = useState<{ id: string; action: 'VERIFY' | 'REJECT' | 'RECORD_ALTERNATIVE_EVIDENCE' | 'UNABLE_TO_VERIFY' | 'reverse' }>();

  async function refresh() {
    const [listResult, rewardResult] = await Promise.all([
      request<{ items: Listing[] }>('/v1/community/listings'),
      request<Rewards>('/v1/community/rewards')
    ]);
    setList(listResult.data?.items ?? []);
    setRewards(rewardResult.data ?? undefined);
    setError(listResult.error ?? rewardResult.error ?? '');
  }

  useEffect(() => { void refresh().finally(() => setBusy(false)); }, []);
  useEffect(() => { if (initialMatchId) void showHistory(initialMatchId); }, [initialMatchId]);

  async function showHistory(id: string) {
    setBusy(true);
    setHistory(undefined);
    setError('');
    try {
      const result = await request<{ items: NonNullable<typeof history> }>('/v1/community/matches/' + id + '/history');
      if (result.error) setError(result.error);
      else setHistory(result.data.items);
    } finally { setBusy(false); }
  }

  async function loadOlderRewards() {
    if (!rewards?.nextCursor) return;
    setBusy(true);
    try {
      const result = await request<Rewards>('/v1/community/rewards?cursor=' + rewards.nextCursor);
      if (result.error) setError(result.error);
      else setRewards({ ...result.data, items: [...rewards.items, ...result.data.items] });
    } finally { setBusy(false); }
  }

  async function submit(path: string, body: object, feedback: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request(path, { method: 'POST', body: JSON.stringify(body) });
      if (result.error) { setError(result.error); return; }
      setMessage(feedback);
      setReview(undefined);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const openRequests = list.filter(item => item.kind === 'REQUEST' && item.status === 'OPEN');
  const selectedRequest = openRequests.find(item => item.id === requestId);
  const openOffers = list.filter(item => item.kind === 'OFFER' && item.status === 'OPEN' && item.category === selectedRequest?.category);
  function match(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void submit('/v1/community/matches', {
      requestId, offerId: values.get('offerId'), incidentId: String(values.get('incidentId')).trim() || undefined
    }, 'Match recorded. The contributor can now accept it.');
  }

  return <section className={styles.desk}>
    <div className={styles.title}><div><h1>Assistance & rewards</h1>
      <p>Match low-risk help and review independently confirmed contributions.</p></div>
      <button disabled={busy} onClick={async () => {
        setBusy(true);
        try { await refresh(); } finally { setBusy(false); }
      }}>Refresh</button></div>
    {busy && <p role="status">Updating assistance records…</p>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <section className={styles.panel}>
      <h2>Match a request and offer</h2>
      <form className={styles.matchForm} onSubmit={match}>
        <label>Request<select required value={requestId} onChange={event => setRequestId(event.target.value)}>
          <option value="">Choose a request</option>
          {openRequests.map(item => <option key={item.id} value={item.id}>{label(item.category)} · {item.area} · {item.description}</option>)}
        </select></label>
        <label>Offer<select key={requestId} name="offerId" required defaultValue="">
          <option value="">Choose a matching offer</option>
          {openOffers.map(item => <option key={item.id} value={item.id}>{item.area} · {item.description}</option>)}
        </select></label>
        <label>Verified incident ID (optional)<input name="incidentId" placeholder="Link to an assigned team" /></label>
        <button disabled={busy || !selectedRequest || !openOffers.length}>Create match</button>
      </form>
    </section>
    {review && <section className={styles.panel}>
      <h2>{review.action === 'reverse' ? 'Reverse credit' : review.action === 'VERIFY' ? 'Verify fulfillment' : label(review.action)}</h2>
      <form onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const reason = form.get('reason');
        const citizenReason = form.get('citizenReason') || undefined;
        void submit(review.action === 'reverse' ? `/v1/community/rewards/${review.id}/reverse`
          : `/v1/community/matches/${review.id}/actions`, { reason, citizenReason, ...(review.action === 'RECORD_ALTERNATIVE_EVIDENCE' && { reviewerId: form.get('reviewerId') }), ...(review.action === 'reverse' ? {} : { action: review.action }) },
          'Decision recorded. Wallet history shows any posted credit.');
      }}>
        {review.action === 'RECORD_ALTERNATIVE_EVIDENCE' && <label>Independent reviewer account ID<input required name="reviewerId" /></label>}
        {['VERIFY', 'reverse'].includes(review.action) && <label>Explanation visible to the contributor<textarea name="citizenReason" minLength={4} maxLength={500} required /></label>}
        <label>Internal evidence or reason<textarea name="reason" minLength={4} maxLength={500} required /></label>
        <button disabled={busy}>Record decision</button> <button type="button" onClick={() => setReview(undefined)}>Cancel</button>
      </form>
    </section>}
    <section className={styles.panel}>
      <h2>Requests and offers</h2>
      {!list.length && !busy && <p>{error ? 'Assistance records unavailable.' : 'No assistance listings yet.'}</p>}
      <div className={styles.rows}>{list.map(item => {
        const match = item.requestMatch ?? item.offerMatch;
        return <article key={item.id}>
          <div><strong>{label(item.kind)} · {label(item.category)}</strong><p>{item.description}</p>
            <small>{item.linkedEmergency ? `Linked to ${item.incidentId} · ` : ''}{item.area}{item.quantity ? ` · Quantity ${item.quantity}` : ''}</small></div>
          <div className={styles.controls}><span>{label(item.status)}</span>
            {item.kind === 'OFFER' && match && <button disabled={busy} onClick={() => void showHistory(match.id)}>Match history</button>}
            {item.kind === 'OFFER' && match && !['VERIFIED', 'REJECTED', 'UNABLE_TO_VERIFY', 'CANCELLED'].includes(item.status) &&
              <><button disabled={busy} onClick={() => setReview({ id: match.id, action: 'REJECT' })}>Reject</button>
                {item.status === 'COMPLETION_SUBMITTED' &&
                  <button disabled={busy} onClick={() => setReview({ id: match.id, action: 'RECORD_ALTERNATIVE_EVIDENCE' })}>Record alternative evidence</button>}
                {['COMPLETION_SUBMITTED', 'ALTERNATIVE_EVIDENCE_REVIEW', 'FULFILLMENT_CONFIRMED', 'DISPUTED'].includes(item.status) &&
                  <button disabled={busy} onClick={() => setReview({ id: match.id, action: 'UNABLE_TO_VERIFY' })}>Unable to verify</button>}
                {['FULFILLMENT_CONFIRMED', 'ALTERNATIVE_EVIDENCE_REVIEW'].includes(item.status) && <button disabled={busy} onClick={() => setReview({ id: match.id, action: 'VERIFY' })}>Verify</button>}</>}
          </div>
        </article>;
      })}</div>
    </section>
    {history && <section className={styles.panel}><h2>Match history</h2>
      <ol>{history.map(event => <li key={event.id}>{label(event.status)} · {new Date(event.createdAt).toLocaleString()}
        {event.locationEvidence && ` · Location evidence ${event.locationEvidence.meters} m from task, reported accuracy ${event.locationEvidence.accuracyMeters} m`}{event.actorId && ' · ' + event.actorId}{event.reason && ' · ' + event.reason}</li>)}</ol>
      <button onClick={() => setHistory(undefined)}>Close history</button>
    </section>}
    <section className={styles.panel}>
      <h2>Reward ledger</h2>
      {rewards?.nextCursor && <button disabled={busy} onClick={() => void loadOlderRewards()}>Load older transactions</button>}
      {rewards && <p>{rewards.availablePoints} available points · {rewards.verifiedContributions} verified contributions</p>}
      {rewards?.items.length === 0 && <p>No point transactions yet.</p>}
      <div className={styles.rows}>{rewards?.items.map(entry => <article key={entry.id}>
        <div><strong>{entry.points > 0 ? '+' : ''}{entry.points} points · {entry.match ? label(entry.match.offer.category) : label(entry.kind)}</strong>
          <p>{entry.reason}</p><p>{entry.groundReportId ? 'Ground report '+entry.groundReportId : 'Assistance match '+entry.matchId}{entry.originalId && ' · Original credit '+entry.originalId}{entry.match?.incidentId && <> · Incident {entry.match.incidentId}</>}</p><small>{new Date(entry.createdAt).toLocaleString()} · {entry.policy}</small></div>
        {entry.kind === 'CREDIT' && entry.matchId && !rewards.items.some(other => other.matchId === entry.matchId && other.kind === 'REVERSAL') &&
          <button disabled={busy} onClick={() => setReview({ id: entry.matchId!, action: 'reverse' })}>Review reversal</button>}
      </article>)}</div>
    </section>
  </section>;
}
