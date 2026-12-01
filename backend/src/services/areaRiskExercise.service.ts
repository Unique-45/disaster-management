import { createHash } from 'node:crypto';
import { z } from 'zod';

const hazard = z.enum(['FLOOD', 'FIRE', 'LANDSLIDE']);
const timestamp = z.string().datetime({ offset: true });
const fixtureKey = z.string().regex(/^exercise-[a-z0-9-]{1,48}$/);
const cell = z.string().regex(/^exercise-grid:-?\d{1,5}:-?\d{1,5}$/);
const sourceVersion = 'fixture-weather-hazard-v1';
const sixHours = 6 * 3_600_000;
const oneDay = 24 * 3_600_000;

export const areaRiskInput = z.object({
  synthetic: z.literal(true),
  cell,
  coverage: z.enum(['COMPLETE', 'PARTIAL', 'TRUNCATED']),
  observations: z.array(z.object({
    record: fixtureKey,
    contributor: fixtureKey,
    cell,
    observedAt: timestamp,
    review: z.enum(['VERIFIED', 'PENDING', 'REJECTED']),
    duplicate: z.boolean(),
    hazard
  }).strict()).max(500),
  forecast: z.object({
    cell, sourceVersion: z.literal(sourceVersion), issuedAt: timestamp,
    validFrom: timestamp, validUntil: timestamp, hazard, hazardPresent: z.boolean().nullable()
  }).strict().nullable()
}).strict();

export function evaluateAreaRisk(input: z.infer<typeof areaRiskInput>, now = new Date()) {
  const assessedTime = now.getTime();
  const since = assessedTime - oneDay;
  const records = new Map(input.observations.map(row => [row.record, row]));
  const rows = input.observations.filter(row => row.cell === input.cell && row.review === 'VERIFIED' &&
    !row.duplicate && Date.parse(row.observedAt) > since && Date.parse(row.observedAt) <= assessedTime);
  const contributors = new Set(rows.map(row => row.contributor));
  const forecast = input.forecast;
  const corroborated = new Set(rows.filter(row => row.hazard === forecast?.hazard).map(row => row.contributor));
  const issues: string[] = [];
  if (input.coverage !== 'COMPLETE') issues.push('Observation query coverage is incomplete.');
  if (records.size !== input.observations.length) issues.push('Fixture repeats an observation ID.');
  if (contributors.size < 5) issues.push('At least five independent reviewed contributors are required.');
  if (!forecast || forecast.hazardPresent === null) issues.push('Versioned weather hazard indicator is missing.');
  if (forecast && (forecast.cell !== input.cell || Date.parse(forecast.issuedAt) > assessedTime ||
    Date.parse(forecast.issuedAt) <= assessedTime - sixHours || Date.parse(forecast.validFrom) > assessedTime ||
    Date.parse(forecast.validUntil) < assessedTime + sixHours)) {
    issues.push('Forecast does not cover this cell and the next six hours with a current issue time.');
  }
  const state = issues.length > 0 ? 'UNAVAILABLE' :
    forecast?.hazardPresent && corroborated.size >= 2 ? 'ELEVATED' : 'NO_ELEVATED_SIGNAL';
  // A forecast indicator and independently reviewed local observations can disagree.
  // Preserve both signals even when the threshold for elevation is not met.
  const limitations = [...issues];
  if (forecast?.hazardPresent === false && corroborated.size > 0) {
    limitations.push('Reviewed local observations identify a hazard absent from the forecast indicator.');
  }
  if (forecast?.hazardPresent === true && corroborated.size < 2) {
    limitations.push('The forecast hazard lacks corroboration from two independent reviewed contributors.');
  }
  return {
    inputSha256: createHash('sha256').update(JSON.stringify(input)).digest('hex'),
    suppliedObservations: input.observations.length, eligibleObservations: rows.length,
    state, synthetic: true, ruleVersion: 'area-grid-fixture-v1', cell: input.cell, gridKm: 5,
    assessedAt: now.toISOString(), since: new Date(since).toISOString(),
    validUntil: state === 'UNAVAILABLE' ? null : new Date(Math.min(
      assessedTime + sixHours, Date.parse(forecast!.issuedAt) + sixHours,
      ...rows.map(row => Date.parse(row.observedAt) + oneDay)
    )).toISOString(),
    forecast: forecast ? { sourceVersion, issuedAt: forecast.issuedAt, validFrom: forecast.validFrom,
      validUntil: forecast.validUntil, hazard: forecast.hazard, hazardPresent: forecast.hazardPresent } : null,
    coverage: input.coverage, eligibleContributors: contributors.size, corroboratingContributors: corroborated.size,
    evidenceLimitations: limitations,
    interpretation: 'Categorical advisory fixture result. Forecast calibration and operational confidence are unavailable.'
  };
}
