import { describe, it, expect } from 'vitest';
import {
  loginAsRole,
  getIncidents,
  getIncidentHistory,
  getRoadClosures,
  getRescueTeams,
  getRescueAssignments,
  createRescueAssignment,
} from '../lib/api';

describe('Live Backend Verification Suite', () => {
  it('authenticates with the live backend using OPERATOR role', async () => {
    const auth = await loginAsRole('OPERATOR');
    expect(auth.session).not.toBeNull();
    expect(auth.session?.user.role).toBe('OPERATOR');
    expect(auth.session?.token).toBeTruthy();
  });

  it('fetches real incident records from GET /api/emergencies', async () => {
    const res = await getIncidents();
    expect(res.isLive).toBe(true);
    expect(res.incidents.length).toBeGreaterThan(0);
    expect(res.incidents[0].id).toBeTruthy();
  });

  it('fetches real audit history from GET /api/emergencies/:id/history', async () => {
    const incRes = await getIncidents();
    const testId = incRes.incidents[0].id;
    const histRes = await getIncidentHistory(testId);

    expect(histRes.isLive).toBe(true);
    expect(Array.isArray(histRes.history)).toBe(true);
    if (histRes.history.length > 0) {
      expect(histRes.history[0].incidentId).toBe(testId);
    }
  });

  it('fetches real road closure records from GET /api/road-closures', async () => {
    const res = await getRoadClosures();
    expect(res.isLive).toBe(true);
    expect(res.closures.length).toBeGreaterThan(0);
    expect(res.closures[0].locationDescription).toContain('Northbound bridge lane blocked');
  });

  it('fetches real rescue team records from GET /api/rescue-teams', async () => {
    const res = await getRescueTeams();
    expect(res.isLive).toBe(true);
    expect(res.teams.length).toBeGreaterThan(0);
    const teamNames = res.teams.map((t) => t.name);
    expect(
      teamNames.some((name) => name.includes('Medical Unit') || name.includes('NDRF'))
    ).toBe(true);
  });

  it('submits a real rescue assignment using rescueTeamId and verifies it', async () => {
    const incRes = await getIncidents();
    const teamsRes = await getRescueTeams();
    const incidentId = incRes.incidents[0].id;
    const teamId = teamsRes.teams[0].id;

    // Check existing assignments to ensure idempotency
    const beforeRes = await getRescueAssignments();
    const alreadyAssigned = beforeRes.assignments.some(
      (a) => a.incidentId === incidentId && a.teamId === teamId
    );

    if (!alreadyAssigned) {
      const createRes = await createRescueAssignment(
        incidentId,
        teamId,
        'Live verification dispatch test'
      );
      expect(createRes.success).toBe(true);
    }

    const afterRes = await getRescueAssignments();
    expect(afterRes.isLive).toBe(true);
    const found = afterRes.assignments.find(
      (a) => a.incidentId === incidentId && a.teamId === teamId
    );
    expect(found).toBeDefined();
    expect(found?.status).toBe('ASSIGNED');
  });
});
