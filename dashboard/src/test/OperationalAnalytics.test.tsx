import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import OperationalAnalytics from '../components/OperationalAnalytics';
import { request } from '../lib/api';

vi.mock('../lib/api', () => ({ request: vi.fn() }));

it('shows scope, UTC window, source and withheld data, then clears the snapshot on refresh failure', async () => {
  vi.mocked(request).mockImplementation(async path => {
    if (path === '/v1/analytics/scopes') return { data: { items: ['north'] }, isMock: false } as never;
    if (path.includes('weeksAgo=2')) return { data: null, isMock: true, error: 'Report unavailable' } as never;
    return { isMock: false, data: {
      jurisdiction: 'north', policyVersion: 'v1', periodStart: '2026-11-23T00:00:00.000Z',
      periodEnd: '2026-11-30T00:00:00.000Z', generatedAt: '2026-12-01T00:00:00.000Z', metrics: [
        { id: 'reports', label: 'Standard reports', source: 'Human review', availability: 'AVAILABLE',
          cells: [{ label: 'Verified', countBand: [5, 9] }, { label: 'Other', countBand: null }] },
        { id: 'wallet', label: 'Wallet records', source: 'Reward ledger', availability: 'UNAVAILABLE', cells: [] }
      ]
    } } as never;
  });
  render(<OperationalAnalytics />);
  const load = await screen.findByRole('button', { name: 'Load report' });
  fireEvent.click(load);
  expect(await screen.findByText('Verified 5–9')).toBeVisible();
  expect(screen.getByText('Other withheld')).toBeVisible();
  expect(screen.getByText('Source unavailable for this window')).toBeVisible();
  expect(screen.getByText('Human review')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Completed UTC week'), { target: { value: '2' } });
  expect(screen.queryByText('Verified 5–9')).toBeNull();
  fireEvent.click(load);
  expect(await screen.findByRole('alert')).toHaveTextContent('Report unavailable');
  await waitFor(() => expect(request).toHaveBeenLastCalledWith('/v1/analytics?jurisdiction=north&weeksAgo=2'));
});
