import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import RescuePage from './page';
import EmergencyIntelligence from '../../src/components/EmergencyIntelligence';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function submitLogin() {
  render(<RescuePage />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'rescue@resq-demo.invalid' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture credential' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

it('keeps the Rescue Team sign-in visible when a different role is returned', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: { token: 'synthetic', user: { role: 'ADMIN' } } }));
  vi.stubGlobal('fetch', fetch);
  await submitLogin();
  expect((await screen.findByRole('alert')).textContent).toContain('cannot access');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('loads assigned incidents through the responder proxy with the issued session', async () => {
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/login')) {
      expect(JSON.parse(String(init.body)).surface).toBe('rescue');
      return Response.json({ success: true, data: { token: 'synthetic', user: { role: 'RESPONDER' } } });
    }
    expect(url.startsWith('/backend/api/v1/')).toBe(true);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer synthetic');
    return Response.json({ success: true, data: { items: [] } });
  });
  vi.stubGlobal('fetch', fetch);
  await submitLogin();
  expect(await screen.findByText('Your team has no assignments.')).toBeTruthy();
  expect(fetch.mock.calls.map(([url]) => url)).toContain('/backend/api/v1/rescue-assignments?limit=100');
});

it('labels committed initial urgency and later advisory urgency on assigned items', async () => {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('/auth/login')) {
      return Response.json({ success: true, data: { token: 'synthetic', user: { role: 'RESPONDER' } } });
    }
    const item = { rescueTeam: { name: 'Exercise response' }, status: 'ASSIGNED',
      assignedAt: '2026-12-02T00:00:00Z', notes: null };
    return Response.json({ success: true, data: { items: url.includes('rescue-assignments') ? [
      { ...item, id: 'initial', triage: { priority: 'CRITICAL', assessedAt: null } },
      { ...item, id: 'advisory', triage: { priority: 'HIGH', assessedAt: '2026-12-02T00:01:00Z' } }
    ] : [] } });
  });
  vi.stubGlobal('fetch', fetch);
  await submitLogin();
  expect(await screen.findByText('Initial urgency · critical')).toBeTruthy();
  expect(await screen.findByText('Advisory urgency · high')).toBeTruthy();
});

it('shows the assigned-team recommendation and labels the conventional route fallback', async () => {
  const runRoute = vi.fn(async () => ({ chosen: 'a_star' as const, policyVersion: 'tabular-q-route-v2',
    reason: 'RL did not find a valid route', rlRoute: null, baseline: { found: true, path: ['station', 'hospital'] } }));
  render(<EmergencyIntelligence load={async () => ({
    triage: null, areaAlerts: null, areaEvidence: null, routeExerciseAvailable: true,
    assignedRecommendation: { mode: 'SIMULATED', assessedAt: new Date().toISOString(),
      validUntil: new Date(Date.now() + 60_000).toISOString(), etaSeconds: 90,
      reasons: ['Current readiness matches'] }
  })} runRoute={runRoute} />);
  expect(await screen.findByText('Advisory recommendation for your assigned team')).toBeTruthy();
  expect(screen.getByText('Current readiness matches')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Calculate training route' }));
  expect(await screen.findByText(/Simulation · tabular-q-route-v2 · A\* fallback/)).toBeTruthy();
  expect(runRoute).toHaveBeenCalledWith([]);
});

it('acknowledges a dispatched case and records progress and a separate recommendation', async () => {
  let status = 'DISPATCHED';
  const updates: string[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const ok = (data: unknown) => Response.json({ success: true, data });
    if (url.endsWith('/auth/login')) return ok({ token: 'synthetic', user: { role: 'RESPONDER' } });
    const item = { id: 'assignment', rescueTeam: { name: 'Fixture response', teamType: 'EVACUATION' }, status,
      incidentType: 'FLOOD', severity: 'HIGH',
      assignedAt: '2026-12-02T00:00:00Z', notes: null };
    if (url.endsWith('/assignment/status')) {
      const input = JSON.parse(String(init.body));
      status = input.status;
      updates.push(status);
      if (status === 'COMPLETED') expect(input.notes).toBe('Fixture field evidence');
      return ok({ status });
    }
    if (url.includes('/rescue-assignments?')) return ok({ items: status === 'COMPLETED' ? [] : [item] });
    if (url.endsWith('/rescue-assignments/assignment')) return ok({ ...item, incident: {
      id: 'incident', incidentType: 'FLOOD', severity: 'HIGH', description: 'Fixture emergency',
      status: 'ASSIGNED', latitude: null, longitude: null, locationSource: null,
      createdAt: item.assignedAt, receivedAt: item.assignedAt,
    }});
    if (url.endsWith('/emergency-intelligence/incident')) return ok({ routeExerciseAvailable: true });
    return ok({ items: [] });
  });
  vi.stubGlobal('fetch', fetch);
  await submitLogin();
  fireEvent.click(await screen.findByRole('button', { name: /Flood incident.*Fixture response/ }));
  expect(await screen.findByText('Acknowledge when your team has received the dispatch and can respond.')).toBeTruthy();
  const progress = screen.getByRole('list', { name: 'Response progress' });
  expect(within(progress).getByText('Dispatched').closest('li')?.getAttribute('aria-current')).toBe('step');
  expect(await screen.findByRole('button', { name: 'Use device location and request route' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Calculate training route' })).toBeNull();
  expect(fetch.mock.calls.some(([url]) => url.includes('route-exercise'))).toBe(false);
  fireEvent.click(await screen.findByRole('button', { name: 'Acknowledge assignment' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Record en route' }));
  expect((await screen.findByText('Record arrival once your team reaches the incident.'))).toBeTruthy();
  fireEvent.click(await screen.findByRole('button', { name: 'Record arrival' }));
  const recommendation = await screen.findByRole('button', { name: 'Recommend resolution' });
  expect((recommendation as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(/Observed field evidence/), { target: { value: 'Fixture field evidence' } });
  fireEvent.click(recommendation);
  expect(await screen.findByText('Recommendation recorded for Operator review.')).toBeTruthy();
  expect(updates).toEqual(['ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE', 'COMPLETED']);
});
