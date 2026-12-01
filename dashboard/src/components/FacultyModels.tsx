'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { request } from '../lib/api';
import styles from './CommunityDesk.module.css';

type Model = { name: string; version: string; sha256: string };
type Status = { status: 'AVAILABLE' | 'UNAVAILABLE'; checkedAt: string; models?: Model[] };
type Prediction = {
  model: Model;
  generatedAt: string;
  trainingData: 'SIMULATED';
  label: string;
  score: number | null;
  features: Record<string, string | number>;
  indicators?: string[];
};
type Module = 'validation' | 'priority';

const featureLabels: Record<string, string> = {
  description: 'Report description', category: 'Category', severity: 'Severity',
  people: 'People affected', competing: 'Competing incidents'
};
const categories = ['FLOOD', 'FIRE', 'EARTHQUAKE', 'ACCIDENT', 'MEDICAL'];

function Result({ prediction }: { prediction: Prediction }) {
  return <section className={styles.prediction} aria-label={`${prediction.model.name} result`} aria-live="polite">
    <small>{prediction.model.name} · {prediction.model.version}</small>
    <h3>{prediction.label.replaceAll('_', ' ')}</h3>
    <p>{prediction.score === null ? 'Model score unavailable' : `Model score ${Math.round(prediction.score * 100)}%`}
      {' · '}{new Date(prediction.generatedAt).toLocaleString()}</p>
    <dl>{Object.entries(prediction.features).map(([key, value]) =>
      <div key={key}><dt>{featureLabels[key] ?? key}</dt><dd>{value}</dd></div>)}</dl>
    {prediction.indicators?.map(indicator => <p key={indicator}>{indicator}</p>)}
    <small title={prediction.model.sha256}>Artifact SHA-256 {prediction.model.sha256.slice(0, 12)}…</small>
  </section>;
}

export default function FacultyModels() {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState<Module>();
  const [validation, setValidation] = useState<Prediction>();
  const [priority, setPriority] = useState<Prediction>();

  const checkStatus = useCallback(async () => {
    setChecking(true);
    setError('');
    const result = await request<Status>('/v1/operations/predictions/status');
    setStatus(result.data ?? undefined);
    setError(result.error ?? '');
    setChecking(false);
  }, []);
  useEffect(() => { void checkStatus(); }, [checkStatus]);

  async function run(event: FormEvent<HTMLFormElement>, module: Module) {
    event.preventDefault();
    if (busy) return;
    setBusy(module);
    setError('');
    const values = new FormData(event.currentTarget);
    const synthetic = values.get('synthetic') === 'on';
    const input = module === 'validation' ? { description: values.get('description'), synthetic } : {
      category: values.get('category'), severity: Number(values.get('severity')),
      people: Number(values.get('people')), competing: Number(values.get('competing')), synthetic
    };
    const assign = module === 'validation' ? setValidation : setPriority;
    assign(undefined);
    try {
      const response = await request<Prediction>(`/v1/operations/predictions/${module}`, {
        method: 'POST', body: JSON.stringify(input)
      });
      assign(response.data ?? undefined);
      setError(response.error ?? '');
    } finally {
      setBusy(undefined);
    }
  }

  const available = status?.status === 'AVAILABLE';
  return <section className={styles.desk}>
    <div className={styles.title}>
      <div><h1>Risk predictions</h1><p>Trained-model inference for the faculty exercise.</p></div>
      <button disabled={checking} onClick={checkStatus}>{checking ? 'Checking…' : 'Check availability'}</button>
    </div>
    <div className={styles.panel}>
      <p role="status">{checking ? 'Checking the model service…' : available
        ? 'Report Validation and Incident Priority are available.' : 'Inference unavailable. Check the local model service.'}</p>
      <p>Both models were trained on simulated data. Scores are advisory. Authorized personnel make review and assignment decisions.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
    <div className={styles.modelGrid}>
      <section className={styles.panel}>
        <h2>Report Validation</h2>
        <p>Classifies synthetic report text. The exercise uses the trained text model without comparing live reports.</p>
        <form className={styles.modelForm} onSubmit={event => run(event, 'validation')}>
          <label>Synthetic report description
            <textarea name="description" defaultValue="water entering houses near the market" minLength={1} maxLength={2000} required />
          </label>
          <label className={styles.consent}><input type="checkbox" name="synthetic" required /> This report text is synthetic</label>
          <button disabled={!available || !!busy}>{busy === 'validation' ? 'Running validation…' : 'Run Report Validation'}</button>
        </form>
        {validation && <Result prediction={validation} />}
      </section>
      <section className={styles.panel}>
        <h2>Incident Priority</h2>
        <p>Estimates a priority band from category, severity, affected people and competing incidents.</p>
        <form className={styles.modelForm} onSubmit={event => run(event, 'priority')}>
          <div className={styles.modelFields}>
            <label>Category<select name="category" defaultValue="FLOOD">{categories.map(category =>
              <option key={category} value={category}>{category}</option>)}</select></label>
            <label>Severity<select name="severity" defaultValue="4">
              <option value="1">1 · Low</option><option value="2">2 · Medium</option>
              <option value="3">3 · High</option><option value="4">4 · Critical</option>
            </select></label>
            <label>People affected<input name="people" type="number" min={0} max={20} step={1} defaultValue={12} required /></label>
            <label>Competing incidents<input name="competing" type="number" min={0} max={5} step={1} defaultValue={1} required /></label>
          </div>
          <label className={styles.consent}><input type="checkbox" name="synthetic" required /> These incident values are synthetic</label>
          <button disabled={!available || !!busy}>{busy === 'priority' ? 'Running priority model…' : 'Run Incident Priority'}</button>
        </form>
        {priority && <Result prediction={priority} />}
      </section>
    </div>
  </section>;
}
