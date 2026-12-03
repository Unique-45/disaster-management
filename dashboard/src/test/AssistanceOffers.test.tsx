import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import AssistanceOffers from '../components/AssistanceOffers';

afterEach(() => vi.unstubAllGlobals());

test('review stays unconfirmed when the response does not match the selected offer', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({
    success: true, data: { items: [
      { id: 'offer-a', message: 'Sealed water', status: 'OFFERED', canReview: true },
      { id: 'offer-b', message: 'Read-only record', status: 'OFFERED', canReview: false },
    ] },
  })).mockResolvedValueOnce(Response.json({
    success: true, data: { id: 'offer-b', status: 'ACCEPTED' },
  })).mockResolvedValueOnce(Response.json({
    success: true, data: { id: 'offer-a', status: 'ACCEPTED' },
  }));
  vi.stubGlobal('fetch', fetch);
  render(<AssistanceOffers incidentId="report-1" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Accept offer' }));
  expect(await screen.findByText(/Could not confirm the review/)).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Accept offer' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Accept offer' }));
  expect(await screen.findByText('Accepted · Sealed water')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Accept offer' })).toBeNull();
  expect(fetch.mock.calls[1][0]).toContain('/assistance-offers/offer-a/status');
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ status: 'ACCEPTED' });
});
