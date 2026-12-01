import assert from 'node:assert/strict';
import test from 'node:test';
import { areaRiskInput, evaluateAreaRisk } from '../src/services/areaRiskExercise.service.js';
import { teamMatchingInput, rankExerciseTeams } from '../src/services/teamMatchingExercise.service.js';

const now = new Date('2026-12-01T14:00:00Z');
const time = (hours: number) => new Date(now.getTime() + hours * 3600_000).toISOString();
const cell = 'exercise-grid:4:2';
const area = areaRiskInput.parse({
  synthetic: true, cell, coverage: 'COMPLETE',
  observations: Array.from({ length: 5 }, (_, index) => ({
    record: `exercise-report-${index}`, contributor: `exercise-contributor-${index}`,
    cell, observedAt: time(-1), review: 'VERIFIED', duplicate: false, hazard: 'FLOOD'
  })),
  forecast: { cell, sourceVersion: 'fixture-weather-hazard-v1', issuedAt: time(-1),
    validFrom: time(-1), validUntil: time(6), hazard: 'FLOOD', hazardPresent: true }
});

test('area exercise abstains on missing, incomplete, old or repeated evidence', () => {
  const forecast = area.forecast!;
  const result = evaluateAreaRisk(area, now);
  assert.equal(result.state, 'ELEVATED');
  assert.equal(result.validUntil, time(5));
  const conflicting = evaluateAreaRisk({ ...area, forecast: { ...forecast, hazardPresent: false } }, now);
  assert.equal(conflicting.state, 'NO_ELEVATED_SIGNAL');
  assert.match(conflicting.evidenceLimitations.join(' '), /absent from the forecast/);
  assert.equal(conflicting.eligibleObservations, 5);
  assert.notEqual(conflicting.inputSha256, result.inputSha256);
  assert.equal(result.inputSha256, evaluateAreaRisk(area, now).inputSha256);
  const hazardsDiffer = area.observations.map((item, index) => index === 0 ? item : { ...item, hazard: 'FIRE' as const });
  assert.equal(evaluateAreaRisk({ ...area, observations: hazardsDiffer }, now).state, 'NO_ELEVATED_SIGNAL');
  for (const input of [
    { ...area, coverage: 'TRUNCATED' as const },
    { ...area, forecast: null },
    { ...area, forecast: { ...forecast, hazardPresent: null } },
    { ...area, forecast: { ...forecast, issuedAt: time(-6) } },
    { ...area, observations: area.observations.map(item => ({ ...item, observedAt: time(-24) })) },
    { ...area, observations: [...area.observations, area.observations[0]] },
    { ...area, observations: area.observations.map((item, index) => ({ ...item, duplicate: index === 0 })) },
    { ...area, observations: area.observations.map(item => ({ ...item, contributor: 'exercise-one' })) }
  ]) assert.equal(evaluateAreaRisk(input, now).state, 'UNAVAILABLE');
});

test('matching orders reviewed demand and withholds stale, full, unsuitable and unrouteable teams', () => {
  const base = { id: 'exercise-near', jurisdiction: 'exercise-west', teamType: 'EVACUATION',
    updatedAt: time(0), available: true, totalCapacity: 2, activeLoad: 0 };
  const input = teamMatchingInput.parse({
    synthetic: true,
    incidents: [
      { id: 'exercise-lower', jurisdiction: 'exercise-west', category: 'FLOOD',
        reviewedUrgency: 'HIGH', waitingSince: time(-2), requiredCapacity: 2 },
      { id: 'exercise-urgent', jurisdiction: 'exercise-west', category: 'FLOOD',
        reviewedUrgency: 'CRITICAL', waitingSince: time(-1), requiredCapacity: 2 }
    ],
    teams: [base, { ...base, id: 'exercise-stale', updatedAt: time(-1) },
      { ...base, id: 'exercise-full', activeLoad: 2 },
      { ...base, id: 'exercise-medical', teamType: 'MEDICAL' },
      { ...base, id: 'exercise-far', jurisdiction: 'exercise-east' },
      { ...base, id: 'exercise-unrouted' }
    ],
    routes: ['exercise-lower', 'exercise-urgent'].map(incidentId => ({
      incidentId, teamId: base.id, generatedAt: time(0), feasible: true, etaMinutes: 12, distanceKm: 3
    }))
  });
  const outcome = rankExerciseTeams(input, now)!;
  assert.equal(outcome.items[0].incidentId, 'exercise-urgent');
  assert.equal(outcome.items[0].candidate?.teamId, base.id);
  assert.equal(outcome.items[1].candidate, null);
  assert.deepEqual(outcome.items[0].excluded.map(team => team.reason), [
    'AVAILABILITY_UNCONFIRMED', 'INSUFFICIENT_CONFIRMED_CAPACITY', 'UNSUITABLE_CAPABILITY',
    'OUT_OF_JURISDICTION', 'ROUTE_EVIDENCE_MISSING'
  ]);
});
