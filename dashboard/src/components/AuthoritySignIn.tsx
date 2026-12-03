'use client';

import { useState, type FormEvent } from 'react';
import styles from './AuthoritySignIn.module.css';

export default function AuthoritySignIn({ surface, onSignIn }: {
  surface: 'Admin' | 'Rescue Team';
  onSignIn: (email: string, password: string, code?: string) => Promise<string | undefined>;
}) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [factor, setFactor] = useState('');
  const [enrollmentMessage, setEnrollmentMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const values = new FormData(event.currentTarget);
    try {
      setError(await onSignIn(String(values.get('email')), String(values.get('password')), String(values.get('code') || '') || undefined));
    } catch {
      setError('The service is unavailable. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !factor) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setEnrollmentMessage('');
    try {
      const response = await fetch('/backend/api/v1/privileged-access/enroll', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, factor }), signal: AbortSignal.timeout(12000)
      });
      const payload = await response.json();
      if (!response.ok || payload?.data?.enrolled !== true) throw new Error(payload?.error?.message || 'Enrollment unavailable.');
      form.reset();
      setFactor('');
      setEnrollmentMessage('Authenticator enrolled. Wait for the next code to sign in.');
    } catch (failure) {
      setEnrollmentMessage(failure instanceof Error ? failure.message : 'Enrollment unavailable.');
    } finally { setBusy(false); }
  }
  return (
    <main className={styles.surface}>
      <div className={styles.intro}>
        <p className={styles.brand}>ResQ-Safe 360</p>
        <h1>{surface} Dashboard</h1>
        <p>{surface === 'Admin'
          ? 'Review incoming incidents and coordinate the response from one workspace.'
          : 'Review assignments, acknowledge receipt and record your team’s progress.'}</p>
      </div>
      <form method="post" onSubmit={submit} className={styles.card}>
        <h2>Sign in</h2>
        <label htmlFor="email">Email</label>
        <input id="email" required type="email" name="email" autoComplete="username" />
        <label htmlFor="password">Password</label>
        <input id="password" required name="password" type="password" autoComplete="current-password" />
        <label htmlFor="authenticator-code">Authenticator code</label>
        <input id="authenticator-code" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" />
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <details className={styles.card}>
        <summary>Enroll with a staff invitation</summary>
        <form onSubmit={enroll} method="post">
          <label>Assigned email <input required name="email" type="email" autoComplete="username" /></label>
          <label>Invitation <input required name="invitation" type="password" autoComplete="off" minLength={43} maxLength={43} /></label>
          <label>New password <input required name="password" type="password" autoComplete="new-password" minLength={15} /></label>
          {!factor && <button type="button" disabled={busy} onClick={() => {
            const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
            const bytes = crypto.getRandomValues(new Uint8Array(32));
            setFactor(Array.from(bytes, value => alphabet[value & 31]).join(''));
          }}>Generate setup key</button>}
          {factor && <>
            <p>Add this key to your authenticator as a time-based entry. Use six digits and a 30-second interval.</p>
            <code>{factor}</code>
            <label>First code <input required name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" /></label>
            <button disabled={busy}>Complete enrollment</button>
          </>}
          {enrollmentMessage && <p role="status">{enrollmentMessage}</p>}
        </form>
      </details>
    </main>
  );
}
