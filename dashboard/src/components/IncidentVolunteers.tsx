'use client';

import { useEffect, useState } from 'react';

export type VolunteerSummary = {
  active: boolean;
  queuedAt: string | null;
  processedAt: string | null;
  inboxEntries: number;
  recipientOpens: number;
  recipientAcknowledgements?: number;
  items: { id: string; response: string; respondedAt: string | null }[];
};

export default function IncidentVolunteers({ load }: { load: () => Promise<VolunteerSummary | undefined> }) {
  const [summary, setSummary] = useState<VolunteerSummary>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    async function fetchSummary() {
      try {
        const result = await load();
        if (active) { setSummary(result); setError(false); }
      } catch {
        if (active) setError(true);
      }
    }
    void fetchSummary();
    const timer = setInterval(fetchSummary, 10_000);
    return () => { active = false; clearInterval(timer); };
  }, [load]);

  if (!summary?.queuedAt && !error) return null;
  return <section aria-label="Nearby volunteer responses">
    <h3>Nearby volunteer responses</h3>
    {error && <p role="status">Could not refresh volunteer responses.</p>}
    {summary?.queuedAt && <>
      <p>{summary.processedAt ? `${summary.inboxEntries} in-app inbox entries · ${summary.recipientOpens} opened · ${summary.recipientAcknowledgements ?? 0} acknowledged` : 'Nearby recipient matching queued'}</p>
      <p>{summary.active ? 'Accepting low-risk offers' : 'Responses closed'} · Device push unavailable</p>
      {summary.items.length === 0 ? <p>No volunteer offers recorded.</p> : <ul>
        {summary.items.map(item => <li key={item.id}>{item.response.toLowerCase()}
          {item.respondedAt && ` · ${new Date(item.respondedAt).toLocaleString()}`}</li>)}
      </ul>}
    </>}
  </section>;
}
