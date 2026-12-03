'use client';

import { useCallback, useEffect, useState } from 'react';
import { request } from '../lib/api';

type Offer = { id: string; message: string | null; status: string; canReview: boolean };
type Review = 'ACCEPTED' | 'DECLINED';
const labels: Record<string, string> = {
  OFFERED: 'Offered', ACCEPTED: 'Accepted', DECLINED: 'Declined',
  IN_PROGRESS: 'In progress', COMPLETED: 'Completion submitted',
  CANCELLED: 'Withdrawn', EXPIRED: 'Expired',
};

export default function AssistanceOffers({ incidentId }: { incidentId: string }) {
  const [offers, setOffers] = useState<Offer[]>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const list = useCallback(async (signal?: AbortSignal) => {
    const params = new URLSearchParams({ incidentId, limit: '100' });
    const result = await request<{ items: Offer[] }>(`/v1/assistance-offers?${params}`, { signal });
    if (signal?.aborted) return;
    if (result.error || !Array.isArray(result.data?.items)) {
      setError('Could not load assistance offers.');
      return;
    }
    setError('');
    setOffers(result.data.items);
  }, [incidentId]);

  useEffect(() => {
    const controller = new AbortController();
    void list(controller.signal);
    return () => controller.abort();
  }, [list]);

  async function review(offer: Offer, status: Review) {
    setPending(true);
    const result = await request<{ id: string; status: string }>(
      `/v1/assistance-offers/${encodeURIComponent(offer.id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    );
    if (result.error || result.data?.id !== offer.id || result.data.status !== status) {
      setError('Could not confirm the review. Refresh to check the recorded status.');
    } else {
      setOffers(current => current?.map(item => item.id === offer.id ? { ...item, status, canReview: false } : item));
      setError('');
    }
    setPending(false);
  }

  return <section aria-label="Assistance offers">
    <h3>Assistance offers</h3>
    {error && <p role="status">{error}</p>}
    <button type="button" disabled={pending} onClick={() => void list()}>Refresh offers</button>
    {offers?.length === 0 && !error && <p>No assistance offers recorded.</p>}
    {offers && offers.length > 0 && <ul>{offers.map(offer => (
      <li key={offer.id}>
        <p>{labels[offer.status] ?? offer.status}{offer.message && ` · ${offer.message}`}</p>
        {offer.canReview && offer.status === 'OFFERED' && <>
          <button type="button" disabled={pending} onClick={() => void review(offer, 'ACCEPTED')}>Accept offer</button>
          <button type="button" disabled={pending} onClick={() => void review(offer, 'DECLINED')}>Decline offer</button>
        </>}
      </li>
    ))}</ul>}
  </section>;
}
