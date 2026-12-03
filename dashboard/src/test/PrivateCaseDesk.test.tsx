import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PrivateCaseDesk from '../components/PrivateCaseDesk';

describe('Private case desk', () => {
  it('uses the server cursor with the filters from the current case list', async () => {
    const first = { id: 'first', reference: 'COMP-FIRST', kind: 'COMPENSATION', status: 'SUBMITTED' };
    const older = { ...first, id: 'older', reference: 'COMP-OLDER' };
    const client = vi.fn(async (path: string) => {
      if (path === '/private-cases?') return { items: [first], nextCursor: first.id };
      if (path === '/private-cases?cursor=first') return { items: [older], nextCursor: null };
      if (path === '/private-cases/sightings') return { items: [] };
      throw new Error('Unexpected request');
    });
    render(<PrivateCaseDesk client={<T,>(path: string) => client(path) as Promise<T>} />);
    const more = await screen.findByRole('button', { name: 'Load more' });
    fireEvent.change(screen.getByLabelText('Case type'), { target: { value: 'MISSING_PERSON' } });
    fireEvent.click(more);
    expect(await screen.findByRole('button', { name: older.reference })).toBeVisible();
    expect(screen.getByRole('button', { name: first.reference })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(client).toHaveBeenCalledWith('/private-cases?cursor=first');
  });

  it('loads the scoped queue and shows unverified disbursement separately from authorization', async () => {
    const record = {
      id: 'compensation-fixture', reference: 'COMP-EXAMPLE', kind: 'COMPENSATION',
      status: 'PAYMENT_PROCESSING', revision: 5, jurisdictionKey: 'north',
      policyVersion: 'approved-1', approvedMinor: 1200, currency: 'INR'
    };
    const client = vi.fn(async (path: string) => {
      if (path === '/private-cases?') return { items: [record] };
      if (path === '/private-cases/sightings') return { items: [] };
      if (path === '/private-cases/' + record.id) {
        return { ...record, files: [], changes: [], actions: [], sightings: [], related: [], reviewers: [] };
      }
      throw new Error('Unexpected request');
    });
    render(<PrivateCaseDesk client={<T,>(path: string) => client(path) as Promise<T>} />);
    fireEvent.click(await screen.findByRole('button', { name: record.reference }));
    expect(await screen.findByText('Processing recorded. Settlement is unverified.')).toBeVisible();
    expect(screen.getByText(/Authorized 1200 minor units/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Record action' })).toBeNull();
  });
});
