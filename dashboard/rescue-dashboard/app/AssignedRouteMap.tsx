'use client';

import { useEffect, useRef, useState } from 'react';

export type Coordinate = [number, number];
export type Location = { latitude: number; longitude: number };
export type RoadCondition = {
  kind: 'CLOSURE' | 'FLOOD' | 'DISASTER_HAZARD';
  status: 'VERIFIED_PROHIBITED' | 'VERIFIED_ADVISORY' | 'REPORTED' | 'STALE';
  source: string;
  observedAt: string;
  coordinate: Coordinate;
};

export default function AssignedRouteMap({ origin, destination, coordinates, conditions, mapRoads }: {
  origin: Location; destination: Location; coordinates: Coordinate[]; conditions: RoadCondition[]; mapRoads?: Coordinate[][];
}) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let map: import('leaflet').Map | undefined;
    void import('leaflet').then(L => {
      if (disposed || !container.current) return;
      setFailed(false);
      const latLng = ([longitude, latitude]: Coordinate): [number, number] => [latitude, longitude];
      const start: [number, number] = [origin.latitude, origin.longitude];
      const end: [number, number] = [destination.latitude, destination.longitude];
      const line = coordinates.map(latLng);
      // Keep responder/incident map extents in the dashboard. No external tile requests.
      map = L.map(container.current, { attributionControl: false, maxZoom: 18 });
      map.fitBounds(L.latLngBounds([start, end, ...line]), { padding: [20, 20] });
      for (const road of mapRoads ?? []) {
        L.polyline(road.map(latLng), { color: '#64748b', weight: 2, dashArray: '4 5' }).addTo(map);
      }
      if (line.length) L.polyline(line, { color: '#2563eb', weight: 5 }).addTo(map);
      L.circleMarker(start, { radius: 7, color: '#047857', fillOpacity: 1 }).addTo(map).bindTooltip('Responder');
      L.circleMarker(end, { radius: 7, color: '#6d28d9', fillOpacity: 1 }).addTo(map).bindTooltip('Assigned incident');
      for (const condition of conditions) {
        L.circleMarker(latLng(condition.coordinate), { radius: 4,
          color: condition.status === 'VERIFIED_PROHIBITED' ? '#b91c1c' : '#a16207', fillOpacity: .9 })
          .addTo(map).bindTooltip(condition.kind.toLowerCase().replaceAll('_', ' '));
      }
    }).catch(() => {
      map?.remove();
      map = undefined;
      if (!disposed) setFailed(true);
    });
    return () => { disposed = true; map?.remove(); };
  }, [origin, destination, coordinates, conditions, mapRoads]);

  return <>
    <div ref={container} role="region" aria-label="Assigned rescue route map" className="assigned-route-map" hidden={failed} />
    {failed ? <p role="status">Route map unavailable.</p>
      : <p>Green: responder · Purple: incident · Blue: road route · Gray: nearby roads · Red: verified prohibition · Amber: other road evidence</p>}
  </>;
}
