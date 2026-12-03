import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import EmergencyIntelligence from '../components/EmergencyIntelligence';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('stops showing the Model 2 estimate and the draft control when the assessment expires', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));
  const assessment = {
    id: 'area-fixture', validUntil: '2026-12-02T10:00:02Z', alertId: null,
    mode: 'SIMULATED', state: 'EXERCISE_CANDIDATE',
    result: { acceptedReportsUsed: 6, estimatedWeather: { rain_mm: 8, conflicts: [] },
      sourceEvidence: [{ name: 'Fixture forecast', validAt: '2026-12-02T10:00:00Z' }] }
  };
  await act(async () => render(<EmergencyIntelligence
    load={async () => ({ triage: null, areaAlerts: null, areaEvidence: null, model2: assessment,
      areaAssessmentAvailable: true })}
    assessArea={async () => assessment}
    draftAlert={async () => undefined}
  />));
  expect(screen.getByText(/Estimated precipitation 8 mm/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Create simulation alert draft' })).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByText(/Assessment expired or validity unavailable/)).toBeTruthy();
  expect(screen.queryByText(/Estimated precipitation/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Create simulation alert draft' })).toBeNull();
});
