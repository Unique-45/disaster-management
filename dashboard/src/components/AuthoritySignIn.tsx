'use client';

import { useState, type FormEvent } from 'react';
import styles from './AuthoritySignIn.module.css';

export default function AuthoritySignIn({ surface, onSignIn }: {
  surface: 'Admin' | 'Rescue Team';
  onSignIn: (email: string, password: string) => Promise<string | undefined>;
}) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const values = new FormData(event.currentTarget);
    try {
      setError(await onSignIn(String(values.get('email')), String(values.get('password'))));
    } catch {
      setError('The service is unavailable. Try again.');
    } finally {
      setBusy(false);
    }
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
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
