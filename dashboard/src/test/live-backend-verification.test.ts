import { afterEach, describe, expect, it, vi } from 'vitest';
import { getIncidents, getCurrentSession, setCurrentSession, signIn, signOut } from '../lib/api';

const ok = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 200 });
const denial = new Response(JSON.stringify({ success: false, error: { message: 'Invalid credentials' } }), { status: 401 });

afterEach(() => { setCurrentSession(null); vi.unstubAllGlobals(); });

describe('Credential-backed dashboard API', () => {
  it('uses the approved login with a current server role, sends the bearer token and revokes at logout', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(ok({ token: 'test-session', user: { id: 'test-admin', role: 'ADMIN' } }))
      .mockResolvedValueOnce(ok({ items: [] }))
      .mockResolvedValueOnce(ok({}));
    vi.stubGlobal('fetch', fetch);
    expect((await signIn('fixture@example.invalid', 'test-only-password')).session?.user.role).toBe('ADMIN');
    expect(fetch.mock.calls[0][0]).toMatch(/\/api\/v1\/auth\/login$/);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      email: 'fixture@example.invalid', password: 'test-only-password', surface: 'admin'
    });
    expect((await getIncidents()).isLive).toBe(true);
    expect(fetch.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer test-session');
    await signOut();
    expect(fetch.mock.calls[2][0]).toMatch(/\/api\/v1\/auth\/logout$/);
    expect(getCurrentSession()).toBeNull();
  });

  it('keeps login and incident failures unavailable without generated fixtures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(denial).mockRejectedValueOnce(new Error('offline')));
    expect((await signIn('fixture@example.invalid', 'test-only-password')).session).toBeNull();
    expect(await getIncidents()).toMatchObject({ isLive: false, incidents: [] });
  });
});
