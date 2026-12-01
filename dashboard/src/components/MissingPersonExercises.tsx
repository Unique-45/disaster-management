'use client';

import { useState, type FormEvent } from 'react';

type Case = { id: string; alias: string; area: string; status: string; revision: number };
type Event = { action: string; revision: number; createdAt: string; exerciseReference?: string };
type ExerciseClient = <T>(path: string, init?: RequestInit) => Promise<T>;

const endpoint = '/missing-person-exercises';
const adminActions: Record<string, string[]> = {
  SUBMITTED: ['ASSIGN'], SEARCHING: ['ASSIGN'],
  SIGHTING_PENDING: ['CONFIRM_MATCH', 'REJECT_SIGHTING'], MATCH_CONFIRMED: ['CLOSE'], CLOSED: ['REOPEN']
};

const label = (text: string) => text.replaceAll('_', ' ').toLowerCase();

export default function MissingPersonExercises({ client, teams }: {
  client: ExerciseClient;
  teams?: { id: string; name: string }[];
}) {
  const [records, setRecords] = useState<Case[]>();
  const [selected, setSelected] = useState<(Case & { events: Event[] })>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState('');
  const availableActions = selected ? teams ? adminActions[selected.status] ?? [] :
    selected.status === 'SEARCHING' ? ['SIGHTING'] : [] : [];

  async function perform(run: () => Promise<void>) {
    setError('');
    setBusy(true);
    try { await run(); } catch (err) {
      setError(err instanceof Error ? err.message : 'Exercise request unavailable.');
    } finally { setBusy(false); }
  }

  async function load() {
    try {
      const result = await client<{ items: Case[] }>(endpoint);
      setRecords(result.items);
      setSelected(current => current && result.items.some(record =>
        record.id === current.id && record.revision === current.revision) ? current : undefined);
    } catch (error) {
      setRecords(undefined);
      setSelected(undefined);
      throw error;
    }
  }

  async function open(id: string) {
    setSelected(undefined);
    const item = await client<Case & { events: Event[] }>(endpoint + '/' + id);
    setSelected(item);
    setAction('');
  }

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    await perform(async () => {
      const saved = await client<Case>(endpoint + '/' + selected.id, {
        method: 'PATCH', body: JSON.stringify({
          revision: selected.revision, action,
          exerciseReference: form.get('reference'),
          ...(action === 'ASSIGN' && { teamId: form.get('team') })
        })
      });
      setSelected(undefined);
      setAction('');
      await load();
      if (teams || saved.status === 'SIGHTING_PENDING') await open(saved.id);
    });
  }

  return <section aria-label="Missing-person exercise">
    <h2>Missing-person exercise</h2>
    <p>Use synthetic case identifiers. This exercise sends no public notices or identity disclosures.</p>
    <button disabled={busy} onClick={() => void perform(load)}>Load scoped exercise cases</button>
    {error && <p role="alert">{error}</p>}
    {records && records.length === 0 && <p>No exercise cases available.</p>}
    {records && <ul>{records.map(item => <li key={item.id}>
      <button disabled={busy} onClick={() => void perform(() => open(item.id))}>
        {item.alias} · {label(item.status)}
      </button>
    </li>)}</ul>}
    {selected && <div>
      <h3>{selected.alias} · {label(selected.status)}</h3>
      <p>{selected.area}</p>
      <ol>{selected.events.map(item => <li key={item.revision}>
        {label(item.action)} · {new Date(item.createdAt).toLocaleString()}
        {item.exerciseReference && ' · ' + item.exerciseReference}
      </li>)}</ol>
      {availableActions.length > 0 && <form onSubmit={update}>
        <label>Case action<select value={action} onChange={event => setAction(event.target.value)} required>
          <option value="">Choose an action</option>
          {availableActions.map(item => <option key={item} value={item}>{label(item)}</option>)}
        </select></label>
        {action === 'ASSIGN' && <label>Exercise team<select name="team" required>
          <option value="">Select a team</option>
          {teams?.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select></label>}
        <label>Exercise evidence or decision reference<input name="reference" pattern="exercise-[a-z0-9\-]{1,60}" required /></label>
        <button disabled={busy || !action}>Record case action</button>
      </form>}
    </div>}
  </section>;
}
