import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AssignedRoute from './AssignedRoute';

const drawing = vi.hoisted(() => {
  const map = { fitBounds: vi.fn(), remove: vi.fn() };
  const layer = { addTo: vi.fn(), bindTooltip: vi.fn() };
  layer.addTo.mockReturnValue(layer);
  return { map, layer, polyline: vi.fn((_points: unknown, _style: { dashArray?: string }) => layer), marker: vi.fn(() => layer) };
});
vi.mock('leaflet', () => ({
  map: () => drawing.map, latLngBounds: (points: unknown) => points,
  polyline: drawing.polyline, circleMarker: drawing.marker
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function gps() {
  let receive!: PositionCallback;
  let reject!: PositionErrorCallback;
  const clearWatch = vi.fn();
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: {
    getCurrentPosition: vi.fn(),
    watchPosition: (good, error) => { receive = good; reject = error!; return 4; },
    clearWatch
  } satisfies Geolocation }));
  return {
    fix: (longitude = 0) => receive({
      coords: { latitude: 0, longitude, accuracy: 10 }, timestamp: Date.now()
    } as GeolocationPosition),
    denied: () => reject({ code: 1 } as GeolocationPositionError),
    clearWatch
  };
}

const destination = { latitude: 0, longitude: .002, source: 'USER_PIN' };
const revision = 'a'.repeat(64);
function sample(origin: { longitude: number; latitude: number; accuracyMeters: number; capturedAt: string }) {
  const now = new Date().toISOString();
  return {
    status: 'ROUTE_FOUND' as const, routeId: 'test-route', revision,
    dataMode: 'EXERCISE' as const, algorithm: 'A_STAR' as const, fallbackReason: 'RL_SIMULATION_ONLY' as const,
    origin, destination, calculatedAt: now,
    provenance: { graphSource: 'Fixture graph', graphVersion: 'v1', graphImportedAt: now, graphLicense: 'fixture',
      closureSource: 'Fixture source', closureObservedAt: now, validUntil: new Date(Date.now() + 45_000).toISOString() },
    conditions: [{ kind: 'CLOSURE' as const, status: 'VERIFIED_PROHIBITED' as const, source: 'Verified fixture',
      observedAt: now, coordinate: [.001, 0] as [number, number] }],
    coordinates: [[0, 0], [.002, 0]] as [number, number][],
    distanceMeters: 230, estimatedDurationSeconds: 45,
    alternatives: [{ coordinates: [[0, 0], [.001, .001], [.002, 0]] as [number, number][],
      distanceMeters: 320, estimatedDurationSeconds: 90 }],
    warnings: ['Other road conditions are uncertain.']
  };
}

it('requests authorized device data, maps coordinates, and labels A* and road evidence', async () => {
  const device = gps();
  const load = vi.fn<NonNullable<Parameters<typeof AssignedRoute>[0]['load']>>(
    async ({ position }) => sample(position)
  );
  render(<AssignedRoute destination={destination} load={load} />);
  expect(load).not.toHaveBeenCalled();
  expect(screen.getByText('0.00000, 0.00200')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Use device location and request route' }));
  await act(async () => device.fix());
  expect(load.mock.calls[0][0].position).toMatchObject({ latitude: 0, longitude: 0, accuracyMeters: 10 });
  expect(await screen.findByText('Exercise · A* conventional routing')).toBeTruthy();
  expect(screen.getByText(/0.00000, 0.00000 · ±10 m/)).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Assigned rescue route map' })).toBeTruthy();
  expect(drawing.polyline.mock.calls[0]).toEqual([[[0, 0], [0, .002]], { color: '#2563eb', weight: 5 }]);
  expect(drawing.marker).toHaveBeenCalledTimes(3);
  expect(screen.getByText(/closure · verified prohibited · Verified fixture/)).toBeTruthy();
  expect(screen.getByText('Other road conditions are uncertain.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Displayed route'), { target: { value: '1' } });
  expect(await screen.findByText('0.32 km · Estimated 2 min')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Recalculate route' }));
  expect(await screen.findByText('0.23 km · Estimated 1 min')).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Stop using location' }));
  expect(device.clearWatch).toHaveBeenCalledWith(4);
  expect(screen.queryByRole('region', { name: 'Assigned rescue route map' })).toBeNull();
});

it('rechecks road evidence with a revision, hides invalidated geometry, and reacts to significant movement', async () => {
  vi.useFakeTimers();
  const device = gps();
  const load = vi.fn<Parameters<typeof AssignedRoute>[0]['load']>()
    .mockImplementationOnce(async ({ position }) => sample(position))
    .mockResolvedValueOnce({ status: 'UNCHANGED', revision })
    .mockImplementationOnce(async ({ position }) => ({
      ...sample(position), status: 'NO_ROUTE_FOUND', coordinates: [], alternatives: [], distanceMeters: 0,
      reason: 'NO_FEASIBLE_ROAD_PATH'
    }))
    .mockImplementationOnce(async ({ position }) => sample(position));
  render(<AssignedRoute load={load} />);
  fireEvent.click(screen.getByRole('button', { name: 'Use device location and request route' }));
  await act(async () => device.fix());
  expect(screen.getByText('0.23 km · Estimated 1 min')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
  expect(load.mock.calls[1][0].previousRevision).toBe(revision);
  expect(screen.getByText('0.23 km · Estimated 1 min')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
  expect(screen.getByText(/Route unavailable. No feasible road path/)).toBeTruthy();
  expect(screen.queryByText('0.23 km · Estimated 1 min')).toBeNull();
  await act(async () => device.fix(.00001));
  expect(load).toHaveBeenCalledTimes(3);
  await act(async () => device.fix(.001));
  expect(load.mock.calls[3][0].position.longitude).toBe(.001);
  expect(screen.getByText('0.23 km · Estimated 1 min')).toBeTruthy();
  await act(async () => device.denied());
  expect(screen.getByText('Location permission was denied.')).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'Assigned rescue route map' })).toBeNull();
});

it('shows exercise Model 4 provenance, destination context and scoped route history', async () => {
  const device = gps();
  const load = vi.fn<Parameters<typeof AssignedRoute>[0]['load']>(async ({ position }) => ({
    ...sample(position),
    algorithm: 'RL', policyVersion: 'fixture-q-v1', fallbackReason: null, mapRoads: [[[0, 0], [.001, 0]]],
    areaAlerts: { status: 'AVAILABLE', items: [{
      id: 'alert', title: 'Fixture flood alert', area: 'Fixture area', severity: 'HIGH', source: 'Local demo exercise',
      expiresAt: new Date(Date.now() + 40_000).toISOString()
    }] }
  }));
  const loadHistory = vi.fn<NonNullable<Parameters<typeof AssignedRoute>[0]['loadHistory']>>(async () => ({
    items: [{ id: 'old', previousRouteId: null, calculatedAt: new Date().toISOString(), validUntil: new Date().toISOString(),
      evidence: { algorithm: 'A_STAR', status: 'ROUTE_FOUND', dataMode: 'EXERCISE',
        provenance: { graphVersion: 'fixture-graph', closureSnapshotId: 'fixture-road-1' } } }]
  }));
  render(<AssignedRoute destination={destination} load={load} loadHistory={loadHistory} />);
  fireEvent.click(screen.getByRole('button', { name: 'Use device location and request route' }));
  await act(async () => device.fix());
  expect(await screen.findByText('Exercise · Model 4 RL · Policy fixture-q-v1')).toBeTruthy();
  expect(screen.getByText(/Fixture flood alert/)).toBeTruthy();
  expect(drawing.polyline.mock.calls.some(call => call[1]?.dashArray === '4 5')).toBe(true);
  expect(loadHistory).not.toHaveBeenCalled();
  const details = screen.getByText('Recent route history').closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  expect(await screen.findByText(/Road snapshot fixture-road-1/)).toBeTruthy();
});

it('shows the assigned citizen report even when the area has no published warnings', async () => {
  const device = gps();
  const load = vi.fn<Parameters<typeof AssignedRoute>[0]['load']>(async ({ position }) => ({
    ...sample(position), areaAlerts: { status: 'AVAILABLE', items: [] }
  }));
  const report = { incidentType: 'FLOOD', severity: 'HIGH', createdAt: '2026-12-03T01:00:00Z',
    description: 'Water has entered the house and two people are trapped.' };
  const { rerender } = render(<AssignedRoute destination={destination} report={report} load={load} />);
  const alert = screen.getByRole('region', { name: 'Reported emergency at destination' });
  expect(within(alert).getByText(report.description)).toBeTruthy();
  expect(within(alert).getByText(/Citizen report · flood · Reported severity: high/)).toBeTruthy();
  expect(alert.querySelector('time')?.dateTime).toBe(report.createdAt);
  expect(load).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Use device location and request route' }));
  await act(async () => device.fix());
  expect(await screen.findByText(/No published warnings were found/)).toBeTruthy();
  expect(within(alert).getByText(report.description)).toBeTruthy();

  rerender(<AssignedRoute destination={destination} report={report} reportRefreshFailed load={load} />);
  expect(within(alert).getByRole('status').textContent).toContain('last available details');
});
