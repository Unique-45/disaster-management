'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';

const endpoint = '/v1/privileged-access';
const permissions = ['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY'] as const;

type Account = {
  userId: string; jurisdictionKey: string; validUntil: string; suspendedAt: string | null;
  invitationExpires: string | null;
  user: { displayName: string; role: 'OPERATOR' | 'RESPONDER'; isActive: boolean };
};
type AccessEvent = { id: string; action: string; occurredAt: string };

function invitationCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...Array.from(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export default function PrivilegedAccounts({ teams }: { teams: { id: string; name: string }[] }) {
  const [accounts, setAccounts] = useState<Account[]>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState('OPERATOR');
  const [invitation, setInvitation] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [history, setHistory] = useState<{ account: Account; items: AccessEvent[]; nextCursor: string | null }>();
  async function reload() {
    const result = await request<{ items: Account[]; truncated: boolean }>(endpoint);
    setAccounts(result.data?.items);
    setTruncated(result.data?.truncated === true);
  }
  useEffect(() => { void reload(); }, []);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setInvitation('');
    try { await work(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'The account operation is unavailable.'); }
    finally { setBusy(false); }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await run(async () => {
      const code = invitationCode();
      const result = await request(endpoint, { method: 'POST', body: JSON.stringify({
        role, email: values.get('email'), displayName: values.get('displayName'),
        jurisdiction: values.get('jurisdiction'), validDays: Number(values.get('validDays')),
        invitation: code,
        ...(role === 'OPERATOR' ? { permissions: values.getAll('permission') } : { teamId: values.get('teamId') })
      }) });
      if (result.error) throw new Error(result.error);
      setInvitation(code);
      setMessage('Invitation recorded.');
      await reload();
    });
  }
  async function change(account: Account, action: 'SUSPEND' | 'REENROLL') {
    await run(async () => {
      const code = action === 'REENROLL' ? invitationCode() : undefined;
      const result = await request(endpoint + '/' + account.userId, {
        method: 'PATCH', body: JSON.stringify({ action, invitation: code })
      });
      if (result.error) throw new Error(result.error);
      if (code) setInvitation(code);
      setMessage(action === 'SUSPEND' ? 'Access suspended and sessions revoked.' : 'Recovery invitation issued and previous sessions revoked.');
      setHistory(undefined);
      await reload();
    });
  }
  async function loadHistory(account: Account, cursor?: string) {
    await run(async () => {
      setHistory(undefined);
      const result = await request<{ items: AccessEvent[]; nextCursor: string | null }>(
        endpoint + '/' + account.userId + '/activity' + (cursor ? '?' + new URLSearchParams({ after: cursor }) : ''));
      if (result.error) throw new Error(result.error);
      setHistory({ account, ...result.data, items: cursor ? [...history?.items ?? [], ...result.data.items] : result.data.items });
    });
  }
  if (!accounts) return null;
  return <section className="card" aria-label="Managed staff accounts">
    <h2>Managed staff accounts</h2>
    <form onSubmit={create}>
      <label>Staff email <input name="email" type="email" required /></label>{' '}
      <label>Display name <input name="displayName" maxLength={100} required /></label>{' '}
      <label>Role <select value={role} onChange={event => setRole(event.target.value)}>
        <option value="OPERATOR">Operator</option><option value="RESPONDER">Responder</option>
      </select></label>{' '}
      <label>Jurisdiction key <input name="jurisdiction" maxLength={64} required /></label>{' '}
      <label>Appointment days <input name="validDays" type="number" min={1} max={90} defaultValue={30} required /></label>
      {role === 'OPERATOR' ? <fieldset><legend>Delegated permissions</legend>
        {permissions.map(permission => <label key={permission}><input type="checkbox" name="permission"
          value={permission} defaultChecked={permission === 'READ'} />{permission} </label>)}
      </fieldset> : <label>Rescue team <select name="teamId" required>
        {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
      </select></label>}
      <button disabled={busy}>Create staff invitation</button>
    </form>
    {message && <p role="status">{message}</p>}
    {invitation && <div><p>Give this one-time code to the verified recipient through your approved secure channel.</p>
      <output>{invitation}</output>{' '}<button onClick={() => setInvitation('')}>Hide code</button></div>}
    {truncated && <p>Showing the first 100 managed accounts.</p>}
    <ul>{accounts.map(account => <li key={account.userId}>
      {account.user.displayName} · {account.user.role} · {account.jurisdictionKey} · {' '}
      {new Date(account.validUntil) <= new Date() ? 'Expired' : account.suspendedAt ? 'Suspended' : account.user.isActive ? 'Active' : 'Awaiting enrollment'}
      {' '}<button disabled={busy || !!account.suspendedAt} onClick={() => void change(account, 'SUSPEND')}>Suspend access</button>
      {' '}<button disabled={busy || new Date(account.validUntil) <= new Date()} onClick={() => {
        if (window.confirm('Issue a new invitation and revoke this account’s current sessions?')) {
          void change(account, 'REENROLL');
        }
      }}>Issue recovery invitation</button>
      {' '}<button disabled={busy} onClick={() => void loadHistory(account)}>View activity</button>
    </li>)}</ul>
    {history && <section aria-label="Selected staff activity">
      <h3>{history.account.user.displayName} · Last 30 days</h3>
      {!history.items.length && <p>No scoped events in this period.</p>}
      <ul>{history.items.map(event => <li key={event.id}>
        {event.action.replaceAll('_', ' ').toLowerCase()} · {event.occurredAt}
      </li>)}</ul>
      {history.nextCursor && <button disabled={busy} onClick={() =>
        void loadHistory(history.account, history.nextCursor!)}>Load older events</button>}
    </section>}
  </section>;
}
