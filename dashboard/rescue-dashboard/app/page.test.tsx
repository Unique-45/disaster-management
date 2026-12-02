import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import RescuePage from './page';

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

it('handles disabled community assistance 404 without showing a false error and updates team availability', async () => {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/login')) {
      return Response.json({ success: true, data: { token: 'synthetic', user: { role: 'RESPONDER', displayName: 'Alpha' } } });
    }
    if (url.endsWith('/community/team-assistance')) {
      return Response.json({ success: false, error: { message: 'Not found' } }, { status: 404 });
    }
    if (url.endsWith('/rescue-teams/me') && init?.method !== 'PATCH') {
      return Response.json({
        success: true,
        data: {
          id: 'team-1',
          name: 'NDRF Alpha',
          teamType: 'GENERAL',
          availability: 'AVAILABLE',
          latitude: 28.6139,
          longitude: 77.209,
          locationUpdatedAt: '2026-12-02T00:00:00Z',
        },
      });
    }
    if (url.endsWith('/rescue-teams/me/availability') && init?.method === 'PATCH') {
      return Response.json({
        success: true,
        data: {
          id: 'team-1',
          name: 'NDRF Alpha',
          teamType: 'GENERAL',
          availability: 'BUSY',
          latitude: 28.6139,
          longitude: 77.209,
          locationUpdatedAt: '2026-12-02T00:00:00Z',
        },
      });
    }
    return Response.json({ success: true, data: { items: [] } });
  });
  vi.stubGlobal('fetch', fetch);
  await submitLogin();
  expect(await screen.findByText('Community assistance feed is disabled in standard operational mode.')).toBeTruthy();
  expect(screen.queryByText('Assistance data unavailable.')).toBeNull();

  const select = await screen.findByLabelText('Availability') as HTMLSelectElement;
  fireEvent.change(select, { target: { value: 'BUSY' } });
  expect(await screen.findByText('Team availability set to BUSY.')).toBeTruthy();
});
