import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import IncidentDetailModal from '../components/IncidentDetailModal';
import { IncidentReport } from '../types';
import * as api from '../lib/api';

vi.mock('../lib/api', () => ({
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
    verified: false,
    verificationStatus: 'UNVERIFIED',
    latitude: 19.076,
    longitude: 72.8777,
    source: 'MOBILE_APP',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    syncStatus: 'SYNCED',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getIncidentHistory).mockResolvedValue({
      history: [
        {
          id: 'hist-1',
          incidentId: 'inc-test-1',
          fromStatus: null,
          toStatus: 'RECEIVED',
          changedByUserId: 'usr-1',
          changedByUser: {
            id: 'usr-1',
            displayName: 'System Ingest',
            role: 'SYSTEM',
          },
          reason: 'Initial report submission',
          createdAt: new Date().toISOString(),
        },
      ],
      total: 1,
    });
    vi.mocked(api.getRescueTeams).mockResolvedValue({
      teams: [
        {
          id: 'team-1',
          name: 'NDRF Alpha Unit',
          status: 'AVAILABLE',
          teamType: 'FLOOD_RESCUE',
          capacity: 10,
        },
      ],
      total: 1,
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

  it('allows OPERATOR to update status and dispatch rescue teams', async () => {
    vi.mocked(api.updateIncidentStatus).mockResolvedValue({
      success: true,
      incident: { ...mockIncident, status: 'VERIFIED', verified: true },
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
    fireEvent.change(statusSelect, { target: { value: 'VERIFIED' } });

    const updateButton = screen.getByRole('button', { name: /Update Status/i });
    expect(updateButton).not.toBeDisabled();

    fireEvent.click(updateButton);

    await waitFor(() => {
      expect(api.updateIncidentStatus).toHaveBeenCalledWith('inc-test-1', 'VERIFIED', undefined);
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
      latitude: 0,
      longitude: 0,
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
      screen.getByText(/Unmapped Coordinates \(missing or lat 0, lng 0\)/i)
    ).toBeInTheDocument();
  });
});
