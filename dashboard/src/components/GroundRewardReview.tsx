'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';

type Reward = {
  state: string;
  eligibility: string;
  reason: string;
  revision: number;
  utcDate: string;
  used: number;
  capReached: boolean;
  version: string;
  effectiveAt: string;
  review: { revision: number; actorId: string; reason: string } | null;
  entries: {
    id: string;
    kind: string;
    points: number;
    reviewRevision: number;
    originalId: string | null;
    reason: string;
    reviewerId: string;
    createdAt: string;
    policy: string;
  }[];
};
const label = (value: string) => value.toLowerCase().replaceAll('_', ' ');

export default function GroundRewardReview({ reportId }: { reportId: string }) {
  const [reward, setReward] = useState<Reward | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/v1/operations/ground-reports/' + reportId + '/reward';
  useEffect(() => {
    let current = true;
    void request<Reward>(path).then((result) => {
      if (current) {
        setReward(result.data?.state ? result.data : null);
        setMessage(result.error ?? '');
      }
    });
    return () => {
      current = false;
    };
  }, [path]);
  const reverse = reward?.reason === 'CREDITED';
  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reward || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const response = await request<Reward>(path, {
      method: 'POST',
      body: JSON.stringify({
        action: reverse ? 'REVERSE' : 'CREDIT',
        revision: reward.revision,
        reason: form.get('reason'),
        citizenReason: form.get('citizenReason'),
      }),
    });
    setBusy(false);
    if (response.data) setReward(response.data);
    setMessage(response.error ?? '');
  }
  return (
    <section>
      <h3>Ground-report reward</h3>
      {message && <p role="alert">{message}</p>}
      {reward && (
        <>
          <p>
            Issuance {label(reward.state)} · {reward.version}
          </p>
          <p>
            Human review eligibility · {label(reward.eligibility)}. Reward decision · {label(reward.reason)}.
          </p>
          <p>
            {reward.used} of 3 credits used on {reward.utcDate} UTC
            {reward.capReached && ' · Daily cap reached'}
          </p>
          {reward.review && (
            <p>
              Verification revision {reward.review.revision} · {reward.review.actorId} ·{' '}
              {reward.review.reason}
            </p>
          )}
          {reward.entries.map((entry) => (
            <p key={entry.id}>
              {label(entry.kind)} · {entry.points} points · Transaction {entry.id}
              {entry.originalId && ' · Corrects ' + entry.originalId} · Review {entry.reviewRevision} ·{' '}
              {entry.reason}
              {' · ' + entry.reviewerId + ' · ' + new Date(entry.createdAt).toLocaleString()}
            </p>
          ))}
          {(reverse || (reward.reason === 'ELIGIBLE' && reward.state === 'ACTIVE')) && (
            <form onSubmit={post}>
              <label>
                Internal reward decision reason
                <input name="reason" required minLength={3} maxLength={500} />
              </label>
              <label>
                Explanation to contributor
                <input name="citizenReason" required minLength={3} maxLength={500} />
              </label>
              <button disabled={busy}>{reverse ? 'Reverse original credit' : 'Authorize five points'}</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
