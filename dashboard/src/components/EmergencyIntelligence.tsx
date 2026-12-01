'use client';

import { useEffect, useState } from 'react';

export type EmergencyIntelligenceData = {
  triage: { priority: string; engineVersion: string; factors: string[] | null; assessedAt: string | null; queueAgeSeconds?: number | null; assessmentDelayed?: boolean } | null;
  areaAlerts: { id: string; title: string; area: string; severity: string; source: string; sourceKind: string; expiresAt: string }[] | null;
  areaEvidence: {
    radiusKm: number; since: string; generatedAt: string; limited: boolean;
    counts: { category: string; verified: number; unverified: number }[];
  } | null;
};

export type IncidentWeatherData = {
  source: string;
  state: 'CURRENT' | 'STALE';
  retrievedAt: string;
  current: { temperatureC: number | null; precipitationMm: number | null; windKmh: number | null };
};

export default function EmergencyIntelligence({ load, loadWeather }: {
  load: () => Promise<EmergencyIntelligenceData | undefined>;
  loadWeather?: () => Promise<IncidentWeatherData | undefined>;
}) {
  const [data, setData] = useState<EmergencyIntelligenceData>();
  const [failed, setFailed] = useState(false);
  const [weather, setWeather] = useState<IncidentWeatherData>();
  const [weatherState, setWeatherState] = useState<'IDLE' | 'LOADING' | 'UNAVAILABLE'>('IDLE');

  async function refreshWeather() {
    if (!loadWeather) return;
    setWeatherState('LOADING');
    try {
      const sample = await loadWeather();
      if (!sample?.current || !sample.retrievedAt) {
        setWeatherState('UNAVAILABLE');
        return;
      }
      setWeather(sample);
      setWeatherState('IDLE');
    } catch {
      setWeatherState('UNAVAILABLE');
    }
  }
  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const next = await load();
        if (active) { setData(next); setFailed(!next); }
      } catch {
        if (active) { setData(undefined); setFailed(true); }
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [load]);

  const triage = data?.triage;
  const area = data?.areaEvidence;
  return <section aria-label="Emergency intelligence">
    <h3>Advisory emergency triage</h3>
    {failed ? <p>Emergency intelligence is unavailable.</p> : !data ? <p>Loading triage…</p> :
      !triage ? <p>No triage is recorded for this incident.</p> : <>
        <p>{triage.priority} · {triage.assessedAt ? triage.engineVersion : 'Initial priority · Assessment queued'}</p>
        {triage.assessedAt && <p>Assessed {new Date(triage.assessedAt).toLocaleString()}</p>}
        {triage.assessmentDelayed && <p role="status">Assessment delayed · {triage.queueAgeSeconds} seconds queued. Initial urgency remains visible for manual review.</p>}
        {triage.factors && <ul>{triage.factors.map(factor => <li key={factor}>{factor}</li>)}</ul>}
      </>}
    {loadWeather && <>
      <h3>Incident-area weather</h3>
      <button disabled={weatherState === 'LOADING'} onClick={refreshWeather}>
        {weatherState === 'LOADING' ? 'Checking weather…' : 'Check area weather'}
      </button>
      {weatherState === 'UNAVAILABLE' && <p role="status">Unable to refresh weather.</p>}
      {weather && <p>
        {weather.state === 'STALE' || weatherState === 'UNAVAILABLE' || Date.now() - Date.parse(weather.retrievedAt) > 900000 ? 'Saved weather · ' : ''}
        {weather.source} · Updated {new Date(weather.retrievedAt).toLocaleString()}
        {weather.current.temperatureC != null && ` · ${weather.current.temperatureC} °C`}
        {weather.current.precipitationMm != null && ` · ${weather.current.precipitationMm} mm precipitation`}
        {weather.current.windKmh != null && ` · Wind ${weather.current.windKmh} km/h`}
      </p>}
    </>}
    {data?.areaAlerts != null && <>
      <h3>Platform alerts for this incident area</h3>
      {data.areaAlerts.length === 0 ? <p>No active platform alerts for this location.</p> :
        <ul>{data.areaAlerts.map(alert => <li key={alert.id}>
          {alert.title} · {alert.severity} · {alert.area} · {alert.source}
          {alert.sourceKind === 'DEMO' && ' · Demo'} · Expires {new Date(alert.expiresAt).toLocaleString()}
        </li>)}</ul>}
    </>}
    {area && <>
      <h3>Area observations</h3>
      <p>Within {area.radiusKm} km · Since {new Date(area.since).toLocaleString()}</p>
      {area.counts.length === 0 ? <p>No eligible observations in this area.</p> :
        <ul>{area.counts.map(row => <li key={row.category}>
          {row.category} · {row.verified} verified · {row.unverified} awaiting review
        </li>)}</ul>}
      {area.limited && <p>Counts cover the latest 500 candidate observations.</p>}
      <p>Area risk score unavailable.</p>
    </>}
  </section>;
}
