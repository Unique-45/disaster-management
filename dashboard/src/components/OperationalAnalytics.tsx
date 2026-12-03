'use client';

import { useEffect, useState } from 'react';
import { request } from '../lib/api';

type Snapshot = {
  jurisdiction: string;
  policyVersion: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  metrics: {
    id: string;
    label: string;
    source: string;
    availability: 'AVAILABLE' | 'UNAVAILABLE';
    cells: { label: string; countBand: [number, number] | null }[];
  }[];
};
type Activity = { id: string; action: 'VIEW' | 'EXPORT'; policyVersion: string;
  periodStart: string; accessedAt: string; expiresAt: string | null };

function AnalyticsActivity({ jurisdiction }: { jurisdiction: string }) {
  const [days, setDays] = useState('30');
  const [action, setAction] = useState('');
  const [rows, setRows] = useState<Activity[]>();
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function load(before?: string) {
    setLoading(true);
    setError('');
    if (!before) { setRows(undefined); setNext(null); }
    const query = new URLSearchParams({ jurisdiction, days, ...(action && { action }), ...(before && { before }) });
    try {
      const result = await request<{ items: Activity[]; nextCursor: string | null }>(`/v1/analytics/activity?${query}`);
      if (result.error) throw new Error(result.error);
      setRows(previous => before ? [...previous ?? [], ...result.data.items] : result.data.items);
      setNext(result.data.nextCursor);
    } catch (failure) {
      setRows(undefined);
      setNext(null);
      setError(failure instanceof Error ? failure.message : 'Activity unavailable.');
    } finally { setLoading(false); }
  }

  function reset() { setRows(undefined); setNext(null); setError(''); }
  return <section aria-busy={loading}>
    <h3>My analytics access history</h3>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={event => { event.preventDefault(); void load(); }}>
      <label>Activity period <select disabled={loading} value={days} onChange={event => { setDays(event.target.value); reset(); }}>
        {[7, 30, 90].map(day => <option key={day} value={day}>Last {day} days</option>)}
      </select></label>{' '}
      <label>Activity action <select disabled={loading} value={action} onChange={event => { setAction(event.target.value); reset(); }}>
        <option value="">All actions</option><option value="VIEW">View</option><option value="EXPORT">Export</option>
      </select></label>{' '}
      <button disabled={loading}>Load activity</button>
    </form>
    {rows?.length === 0 && <p>No activity in this period.</p>}
    {!!rows?.length && <table>
      <thead><tr><th>Action</th><th>Accessed</th><th>Report week</th><th>Policy</th><th>Retention deadline</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td>{row.action === 'VIEW' ? 'View' : 'Export'}</td><td>{row.accessedAt}</td><td>{row.periodStart.slice(0, 10)}</td>
        <td>{row.policyVersion}</td><td>{row.expiresAt ?? 'Legacy retention hold'}</td>
      </tr>)}</tbody>
    </table>}
    {next && <button disabled={loading} onClick={() => void load(next)}>Load older activity</button>}
  </section>;
}

export default function OperationalAnalytics() {
  const [scopes, setScopes] = useState<string[]>();
  const [jurisdiction, setJurisdiction] = useState('');
  const [weeksAgo, setWeeksAgo] = useState('1');
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void request<{ items: string[] }>('/v1/analytics/scopes').then(result => {
      if (!active) return;
      if (result.error) setError(result.error);
      else {
        setScopes(result.data.items);
        setJurisdiction(result.data.items[0] ?? '');
      }
    });
    return () => { active = false; };
  }, [attempt]);

  async function load(exportFile: boolean) {
    setBusy(true);
    setError('');
    setSnapshot(undefined);
    const query = new URLSearchParams({ jurisdiction, weeksAgo });
    try {
      const { data, error: failure } = await request<Snapshot>(`/v1/analytics${exportFile ? '/export' : ''}?${query}`);
      if (failure) {
        setError(failure);
        return;
      }
      if (exportFile) {
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        try {
          const download = document.createElement('a');
          download.href = url;
          download.download = `operational-analytics-${data.jurisdiction}-${data.periodStart.slice(0, 10)}.json`;
          download.click();
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      setSnapshot(data);
    } catch {
      setError('The analytics snapshot could not be opened or downloaded.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-labelledby="analytics-title" aria-busy={busy}>
    <h2 id="analytics-title">Operational analytics</h2>
    {error && <p role="alert">{error}</p>}
    {!scopes && !error && <p role="status">Loading authorized jurisdictions…</p>}
    {!scopes && error && <button onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button>}
    {scopes?.length === 0 && <p>No analytics jurisdictions are assigned to this account.</p>}
    {!!scopes?.length && <form onSubmit={event => { event.preventDefault(); void load(false); }}
      style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'end' }}>
      <label>Jurisdiction <select value={jurisdiction} disabled={busy} onChange={event => {
        setJurisdiction(event.target.value); setSnapshot(undefined);
      }}>{scopes.map(key => <option key={key}>{key}</option>)}</select></label>
      <label>Completed UTC week <select value={weeksAgo} disabled={busy} onChange={event => {
        setWeeksAgo(event.target.value); setSnapshot(undefined);
      }}>{[1, 2, 3, 4].map(week => <option key={week} value={week}>{week === 1 ? 'Last week' : `${week} weeks ago`}</option>)}</select></label>
      <button type="submit" disabled={busy}>Load report</button>
      <button type="button" disabled={busy} onClick={() => void load(true)}>Export JSON</button>
    </form>}
    {busy && <p role="status">Fetching an authorized snapshot…</p>}
    {jurisdiction && <AnalyticsActivity key={jurisdiction} jurisdiction={jurisdiction} />}
    {snapshot && <>
      <p>UTC window {snapshot.periodStart.slice(0, 10)} through {snapshot.periodEnd.slice(0, 10)} (exclusive).
        Snapshot generated {snapshot.generatedAt}. Policy {snapshot.policyVersion}.</p>
      <p>Counts are shown in bands. Small groups and groups with no records are withheld. Human review and advisory states reflect the snapshot time.</p>
      <table>
        <thead><tr><th scope="col">Measure</th><th scope="col">Source</th><th scope="col">Records</th></tr></thead>
        <tbody>{snapshot.metrics.map(metric => <tr key={metric.id}>
          <th scope="row">{metric.label}</th>
          <td>{metric.source}</td>
          <td>{metric.availability === 'UNAVAILABLE' ? 'Source unavailable for this window' :
            <ul>{metric.cells.map(cell => <li key={cell.label}>{cell.label} {cell.countBand?.join('–') ?? 'withheld'}</li>)}</ul>}</td>
        </tr>)}</tbody>
      </table>
    </>}
  </section>;
}
