// Print one synthetic fixture using current timestamps. Redirect the output to a JSON file.
const mode = process.argv[2];
const now = new Date();
const at = hours => new Date(now.getTime() + hours * 3600_000).toISOString();
const cell = 'exercise-grid:0:0';
if (mode === 'area') {
  console.log(JSON.stringify({
    synthetic: true, cell, coverage: 'COMPLETE',
    observations: Array.from({ length: 5 }, (_, index) => ({
      record: `exercise-observation-${index}`, contributor: `exercise-source-${index}`,
      cell, observedAt: at(-1), review: 'VERIFIED', duplicate: false,
      hazard: index < 2 ? 'FLOOD' : 'LANDSLIDE'
    })),
    forecast: { cell, sourceVersion: 'fixture-weather-hazard-v1', issuedAt: at(0),
      validFrom: at(0), validUntil: at(7), hazard: 'FLOOD', hazardPresent: true }
  }, null, 2));
} else if (mode === 'matching') {
  console.log(JSON.stringify({
    synthetic: true,
    incidents: [{ id: 'exercise-flood', jurisdiction: 'exercise-west', category: 'FLOOD',
      reviewedUrgency: 'HIGH', waitingSince: at(-1), requiredCapacity: 2 }],
    teams: [{ id: 'exercise-evacuation', jurisdiction: 'exercise-west', teamType: 'EVACUATION',
      updatedAt: at(0), available: true, totalCapacity: 4, activeLoad: 1 }],
    routes: [{ incidentId: 'exercise-flood', teamId: 'exercise-evacuation', generatedAt: at(0),
      feasible: true, etaMinutes: 12, distanceKm: 3 }]
  }, null, 2));
} else {
  console.error('Choose area or matching.');
  process.exitCode = 2;
}
