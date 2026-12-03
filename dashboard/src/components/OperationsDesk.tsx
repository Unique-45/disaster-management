'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import styles from './CommunityDesk.module.css';

type Account = {
  activationMailbox?: string | null; id: string; displayName: string | null; role: string; isActive: boolean;
  activationAllowed?: boolean; maskedMailbox?: string;
  emailVerified: boolean; lifecycleState: string | null; teamName: string | null;
};

export function AccountDirectory() {
  const [items, setItems] = useState<Account[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    request<{ items: Account[] }>('/v1/operations/accounts').then(result => {
      setItems(result.data?.items ?? []);
      setError(result.error ?? '');
      setLoading(false);
    });
  }, [revision]);
  return <section className={styles.desk}>
    <div className={styles.title}><div><h1>Account directory</h1><p>Review roles, account status and responder teams.</p></div></div>
    <div className={styles.panel}>
      <button onClick={() => setRevision(value => value + 1)}>Refresh accounts</button>
      {loading && <p role="status">Loading accounts…</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {!loading && !error && items.length === 0 && <p>No accounts found.</p>}
      <div className={styles.rows}>{items.map(user => <article key={user.id}>
        <div><strong>{user.displayName ?? user.maskedMailbox?.replace(/@resq-demo\.invalid$/i, ' (exercise mailbox)') ?? 'Unnamed account'}</strong><p>{user.role}{user.teamName ? ` · ${user.teamName}` : ''}</p></div>
        <div>{user.isActive ? 'Active' : 'Inactive'} · {user.emailVerified ? 'Verified email' : 'Email unverified'}</div>
        {(user.activationMailbox || user.activationAllowed) && <button onClick={async () => {
          if (user.activationAllowed && !window.confirm('Activate this verified citizen account?')) return;
          const result = await request(`/v1/operations/accounts/${user.id}/activate`, { method: 'POST' });
          if (result.error) setError(result.error);
          else setRevision(value => value + 1);
        }}>Activate {user.activationMailbox?.replace(/@resq-demo\.invalid$/i, ' (exercise mailbox)') ?? 'verified citizen'}</button>}
      </article>)}</div>
    </div>
  </section>;
}

export function CreateTeam({ onCreated }: { onCreated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    const result = await request('/v1/rescue-teams', {
      method: 'POST', body: JSON.stringify({ name: String(data.get('name')).trim(), teamType: data.get('teamType') })
    });
    setBusy(false);
    setError(Boolean(result.error));
    setMessage(result.error ?? 'Rescue team recorded.');
    if (!result.error) { form.reset(); onCreated(); }
  }
  return <section className={`${styles.desk} ${styles.panel}`}>
    <h2>Create rescue team</h2>
    <form className={styles.matchForm} onSubmit={submit}>
      <label>Team name<input name="name" required minLength={2} maxLength={100} /></label>
      <label>Team type<select name="teamType">
        <option value="GENERAL_RELIEF">General relief</option>
        <option value="FIRE_RESCUE">Fire rescue</option>
        <option value="MEDICAL">Medical</option>
        <option value="LOGISTICS">Logistics</option>
      </select></label>
      <button disabled={busy}>Create team</button>
    </form>
    {message && <p role={error ? 'alert' : 'status'}>{message}</p>}
  </section>;
}
