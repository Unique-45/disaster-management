import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import IncidentDetailModal from '../components/IncidentDetailModal';
import { IncidentReport } from '../types';
import * as api from '../lib/api';

vi.mock('../lib/api', () => ({
  request: vi.fn(async () => ({ data: { items: [] }, isMock: false })),
  updateIncidentStatus: vi.fn(),
  getIncidentHistory: vi.fn(),
  getRescueTeams: vi.fn(),
  createRescueAssignment: vi.fn(),
}));

describe('IncidentDetailModal Component and RBAC Authorization', () => {
  const mockIncident: IncidentReport = {
    id: 'inc-test-1',
    description: 'Water levels rising rapidly, families trapped on upper floors.',
    incidentType: 'FLOOD',
    severity: 'CRITICAL',
    status: 'RECEIVED',
    verificationStatus: 'UNVERIFIED',
    latitude: 19.076,
    longitude: 72.8777,
    clientSubmissionId: 'client-demo-1',
    locationSource: 'GPS',
    freshness: 'LIVE',
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getIncidentHistory).mockResolvedValue({
      history: [
        {
          id: 'hist-1',
          incidentId: 'inc-test-1',
          previousStatus: null,
          newStatus: 'RECEIVED',
          changedByUserId: 'usr-1',
          changedByUser: {
            id: 'usr-1',
            displayName: 'System Ingest',
            role: 'OPERATOR',
          },
          reason: 'Initial report submission',
          createdAt: new Date().toISOString(),
        },
      ],
      isLive: true,
    });
    vi.mocked(api.getRescueTeams).mockResolvedValue({
      teams: [
        {
          id: 'team-1',
          name: 'NDRF Alpha Unit',
          status: 'AVAILABLE',
          teamType: 'GENERAL',
          capacity: 10,
        },
      ],
      isLive: true,
    });
  });

  it('renders modal with incident metadata, description, and audit history', async () => {
    render(
      <IncidentDetailModal
        incident={mockIncident}
        currentUserRole="OPERATOR"
        onClose={vi.fn()}
        onStatusUpdated={vi.fn()}
      />
    );

    expect(screen.getByText('FLOOD Emergency')).toBeInTheDocument();
    expect(screen.getByText(/Water levels rising rapidly/)).toBeInTheDocument();
    expect(screen.getByText('CRITICAL')).toBeInTheDocument();
    expect(screen.getByText(/UNVERIFIED/)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Initial report submission/i)).toBeInTheDocument();
    });
  });

  it('allows an Operator to put a received report under review', async () => {
    vi.mocked(api.updateIncidentStatus).mockResolvedValue({
      success: true,
      data: { ...mockIncident, status: 'UNDER_REVIEW' },
    });
    vi.mocked(api.createRescueAssignment).mockResolvedValue({
      success: true,
    });

    const onStatusUpdated = vi.fn();

    render(
      <IncidentDetailModal
        incident={mockIncident}
        currentUserRole="OPERATOR"
        onClose={vi.fn()}
        onStatusUpdated={onStatusUpdated}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Role: OPERATOR/i)).toBeInTheDocument();
    });

    // Select status dropdown (first combobox)
    const comboboxes = screen.getAllByRole('combobox');
    const statusSelect = comboboxes[0];
    fireEvent.change(statusSelect, { target: { value: 'UNDER_REVIEW' } });

    const updateButton = screen.getByRole('button', { name: /Update Status/i });
    expect(updateButton).not.toBeDisabled();

    fireEvent.click(updateButton);

    await waitFor(() => {
      expect(api.updateIncidentStatus).toHaveBeenCalledWith('inc-test-1', 'UNDER_REVIEW', undefined);
      expect(onStatusUpdated).toHaveBeenCalled();
    });
  });

  it('disables modification actions and shows restriction note for CITIZEN role', () => {
    render(
      <IncidentDetailModal
        incident={mockIncident}
        currentUserRole="CITIZEN"
        onClose={vi.fn()}
        onStatusUpdated={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Citizens and non-operator roles cannot change operational status/i)
    ).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /Update Status/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Assign Rescue Team/i })).not.toBeInTheDocument();
  });

  it('displays warning when coordinates are missing or unmapped', () => {
    const unmappedIncident: IncidentReport = {
      ...mockIncident,
      latitude: null,
      longitude: null,
    };

    render(
      <IncidentDetailModal
        incident={unmappedIncident}
        currentUserRole="OPERATOR"
        onClose={vi.fn()}
        onStatusUpdated={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Location unavailable/i)
    ).toBeInTheDocument();
  });

  it('requires a scoped coordinator to enter dispatch evidence and verifies the response', async () => {
    vi.mocked(api.request).mockImplementation(async (path, options) => {
      if (path.includes('/assignments?')) {
        return { data: { items: [{ id: 'dispatch-1', status: 'ASSIGNED' }] } } as never;
      }
      if (path === '/v1/rescue-assignments/dispatch-1/status') {
        expect(options?.method).toBe('PATCH');
        expect(JSON.parse(String(options?.body))).toEqual({
          status: 'DISPATCHED', notes: 'Fixture radio confirmation',
        });
        return { data: { id: 'dispatch-1', status: 'DISPATCHED' } } as never;
      }
      return { data: {} } as never;
    });
    const onStatusUpdated = vi.fn();
    render(<IncidentDetailModal incident={{ ...mockIncident, status: 'ASSIGNED' }}
      currentUserRole="OPERATOR" onClose={vi.fn()} onStatusUpdated={onStatusUpdated} />);
    const dispatch = await screen.findByRole('button', { name: 'Record dispatch' });
    expect(dispatch).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Dispatch evidence' }), { target: { value: 'Fixture radio confirmation' } });
    fireEvent.click(dispatch);
    expect(await screen.findByText('Dispatch recorded. Team acknowledgement is pending.')).toBeInTheDocument();
    expect(onStatusUpdated).toHaveBeenCalledOnce();
  });
});
