'use client';

import { useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import styles from './CommunityDesk.module.css';

type Area = { id: string; createdAt: string; result: {
  cell: string; state: string; eligibleContributors: number; corroboratingContributors: number;
  validUntil: string | null; evidenceLimitations: string[]; inputSha256?: string;
  eligibleObservations?: number; suppliedObservations?: number;
} };
type Match = { incidentId: string; urgency: string;
  candidate: { teamId: string; etaMinutes: number } | null;
  excluded: { teamId: string; reason: string }[];
};
const base = '/v1/operations/intelligence-exercises';

export default function IntelligenceExercises() {
  const [areas, setAreas] = useState<Area[]>();
  const [matches, setMatches] = useState<Match[]>();
  const [mode, setMode] = useState('area');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function loadHistory() {
    const result = await request<{ items: Area[] }>(base + '/area');
    if (result.error) setError(result.error);
    else setAreas(result.data.items);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('fixture');
    setError('');
    if (!(file instanceof File) || file.size === 0 || file.size > 900_000) {
      setError('Select a synthetic JSON fixture under 900 KB.');
      return;
    }
    setBusy(true);
    try {
      const body = JSON.stringify(JSON.parse(await file.text()));
      if (mode === 'area') {
        const result = await request<Area>(base + '/area', { method: 'POST', body });
        if (result.error) setError(result.error);
        else {
          setAreas([result.data]);
          await loadHistory();
        }
      } else {
        const result = await request<{ items: Match[] }>(base + '/matching', { method: 'POST', body });
        if (result.error) setError(result.error);
        else setMatches(result.data.items);
      }
    } catch {
      setError('The fixture could not be read as JSON.');
    } finally {
      setBusy(false);
    }
  }

  return <section className={styles.desk} aria-label="Synthetic intelligence workbench">
    <div className={styles.panel}>
      <h2>Synthetic intelligence workbench</h2>
      <p>Assess exercise inputs in isolation. Results have no authority to issue warnings or assign rescue teams.</p>
      <form className={styles.matchForm} onSubmit={submit}>
        <label>Exercise<select value={mode} disabled={busy} onChange={event => setMode(event.target.value)}>
          <option value="area">Area evidence assessment</option>
          <option value="matching">Rescue team eligibility and ranking</option>
        </select></label>
        <label>Synthetic fixture<input type="file" name="fixture" accept=".json,application/json" required /></label>
        <button disabled={busy}>{busy ? 'Evaluating…' : 'Evaluate fixture'}</button>
      </form>
      <button disabled={busy} onClick={async () => {
        setBusy(true);
        setError('');
        try { await loadHistory(); } finally { setBusy(false); }
      }}>Load area assessment history</button>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {areas && <div>
        <h3>Saved area assessments</h3>
        {areas.length === 0 && <p>No exercise assessments recorded.</p>}
        {areas.map(area => <article key={area.id}>
          <h4>{area.result.cell} · {area.result.state.replaceAll('_', ' ')}</h4>
          <p>Assessed {new Date(area.createdAt).toLocaleString()} · {area.result.eligibleContributors} independent contributors · {area.result.corroboratingContributors} corroborating</p>
          {area.result.inputSha256 && <details><summary>Assessment provenance</summary>
            <p>{area.result.eligibleObservations} of {area.result.suppliedObservations} observations eligible</p>
            <p>Fixture SHA-256 <code style={{overflowWrap: 'anywhere'}}>{area.result.inputSha256}</code></p>
          </details>}
          {area.result.validUntil && <p>{Date.parse(area.result.validUntil) <= Date.now() ? 'Expired' : 'Exercise validity ends'} {new Date(area.result.validUntil).toLocaleString()}</p>}
          {area.result.evidenceLimitations.length > 0 && <ul>{area.result.evidenceLimitations.map(reason => <li key={reason}>{reason}</li>)}</ul>}
        </article>)}
      </div>}
      {matches && <div>
        <h3>Exercise team recommendations</h3>
        {matches.map(match => <article key={match.incidentId}>
          <h4>{match.incidentId} · {match.urgency}</h4>
          <p>{match.candidate ? `${match.candidate.teamId} · Fixture ETA ${match.candidate.etaMinutes} min` : 'No reliable recommendation.'}</p>
          {match.excluded.length > 0 && <ul>{match.excluded.map(team => <li key={team.teamId}>{team.teamId} · {team.reason.toLowerCase().replaceAll('_', ' ')}</li>)}</ul>}
        </article>)}
      </div>}
    </div>
  </section>;
}
