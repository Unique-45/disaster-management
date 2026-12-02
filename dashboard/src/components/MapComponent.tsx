'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import {
  IncidentReport,
  LiveCitizenLocation,
  LiveRescueTeamLocation,
  RoadClosure,
} from '../types';

export function isValidMapCoordinate(
  latitude: number | null | undefined,
  longitude: number | null | undefined
): boolean {
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return false;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return false;
  }
  if (Math.abs(latitude) < 1e-6 && Math.abs(longitude) < 1e-6) {
    return false;
  }
  return true;
}

export function partitionMappedIncidents(incidents: IncidentReport[]) {
  const mapped: IncidentReport[] = [];
  let unmappedCount = 0;
  for (const inc of incidents) {
    if (isValidMapCoordinate(inc.latitude, inc.longitude)) {
      mapped.push(inc);
    } else {
      unmappedCount += 1;
    }
  }
  return { mapped, unmappedCount };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface MapComponentProps {
  incidents: IncidentReport[];
  roadClosures?: RoadClosure[];
  rescueTeams?: LiveRescueTeamLocation[];
  citizens?: LiveCitizenLocation[];
  onSelectIncident?: (incident: IncidentReport) => void;
}

export default function MapComponent({
  incidents,
  roadClosures = [],
  rescueTeams = [],
  citizens = [],
  onSelectIncident,
}: MapComponentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const hasCenteredRef = useRef(false);
  const onSelectIncidentRef = useRef(onSelectIncident);
  onSelectIncidentRef.current = onSelectIncident;

  const { mapped: mappedIncidents, unmappedCount } = useMemo(
    () => partitionMappedIncidents(incidents),
    [incidents]
  );

  const mappedTeams = useMemo(
    () => rescueTeams.filter((team) => isValidMapCoordinate(team.latitude, team.longitude)),
    [rescueTeams]
  );

  const mappedCitizens = useMemo(
    () => citizens.filter((citizen) => isValidMapCoordinate(citizen.latitude, citizen.longitude)),
    [citizens]
  );

  const renderLayers = useRef<() => void>(() => {});
  renderLayers.current = () => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    const layerGroup = layerGroupRef.current;
    if (!L || !map || !layerGroup) return;

    layerGroup.clearLayers();

    if (!hasCenteredRef.current) {
      const firstCoord =
        mappedIncidents[0] != null
          ? [mappedIncidents[0].latitude!, mappedIncidents[0].longitude!]
          : mappedTeams[0] != null
          ? [mappedTeams[0].latitude!, mappedTeams[0].longitude!]
          : mappedCitizens[0] != null
          ? [mappedCitizens[0].latitude, mappedCitizens[0].longitude]
          : null;
      if (firstCoord) {
        map.setView(firstCoord, 12);
        hasCenteredRef.current = true;
      }
    }

    // Road closures first so markers sit above circles
    roadClosures.forEach((closure) => {
      if (!isValidMapCoordinate(closure.latitude, closure.longitude)) return;
      L.circle([closure.latitude, closure.longitude], {
        color: '#E53935',
        fillColor: '#FEE2E2',
        fillOpacity: 0.4,
        weight: 2,
        radius: closure.radiusMeters || 200,
      })
        .addTo(layerGroup)
        .bindPopup(`
          <div style="font-family: system-ui, sans-serif; font-size: 12px; padding: 4px;">
            <div style="font-weight: 800; color: #991B1B; margin-bottom: 2px;">
              Active Road Hazard
            </div>
            <div style="color: #1E293B; margin-bottom: 4px;">
              ${escapeHtml(closure.locationDescription)}
            </div>
            <div style="font-size: 10px; color: #64748B;">
              Status: ${escapeHtml(closure.status)} • Reported: ${new Date(closure.reportedAt).toLocaleTimeString()}
            </div>
          </div>
        `);
    });

    // Citizen live positions
    mappedCitizens.forEach((citizen) => {
      const citizenIcon = L.divIcon({
        className: 'custom-citizen-marker',
        html: `
          <div style="
            width: 18px;
            height: 18px;
            background-color: #6366F1;
            border: 2px solid #FFFFFF;
            border-radius: 50%;
            box-shadow: 0 2px 6px rgba(79, 70, 229, 0.45);
          " title="Active Citizen Presence"></div>
        `,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      L.marker([citizen.latitude, citizen.longitude], { icon: citizenIcon })
        .addTo(layerGroup)
        .bindPopup(`
          <div style="font-family: system-ui, sans-serif; font-size: 12px; padding: 4px;">
            <div style="font-weight: 700; color: #4338CA;">Citizen Live Location</div>
            <div style="color: #1E293B; margin-top: 2px;">${escapeHtml(citizen.displayName || 'Citizen Responder')}</div>
            <div style="font-size: 10px; color: #64748B; margin-top: 4px;">
              Captured: ${new Date(citizen.capturedAt).toLocaleTimeString()}
            </div>
          </div>
        `);
    });

    // Rescue team live positions
    mappedTeams.forEach((team) => {
      const availColor =
        team.availability === 'BUSY'
          ? '#D97706'
          : team.availability === 'OFF_DUTY'
          ? '#64748B'
          : '#059669';
      const teamIcon = L.divIcon({
        className: 'custom-team-marker',
        html: `
          <div style="
            width: 28px;
            height: 28px;
            background-color: ${availColor};
            border: 2px solid #FFFFFF;
            border-radius: 8px;
            box-shadow: 0 4px 10px rgba(15, 23, 42, 0.35);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 11px;
            font-weight: 800;
            font-family: system-ui, sans-serif;
          ">RT</div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      L.marker([team.latitude!, team.longitude!], { icon: teamIcon })
        .addTo(layerGroup)
        .bindPopup(`
          <div style="font-family: system-ui, sans-serif; font-size: 12px; padding: 4px;">
            <div style="font-weight: 800; color: #065F46;">${escapeHtml(team.teamName)}</div>
            <div style="font-size: 11px; color: #334155; margin-top: 2px;">
              ${escapeHtml(team.teamType)} • ${escapeHtml(team.availability)}
            </div>
            ${
              team.locationUpdatedAt
                ? `<div style="font-size: 10px; color: #64748B; margin-top: 4px;">GPS updated: ${new Date(team.locationUpdatedAt).toLocaleTimeString()}</div>`
                : ''
            }
          </div>
        `);
    });

    // Incident markers
    mappedIncidents.forEach((inc) => {
      const isCritical = inc.severity === 'CRITICAL';
      const isHigh = inc.severity === 'HIGH';
      const isVerified = inc.verificationStatus === 'VERIFIED';
      const color = isCritical
        ? '#E53935'
        : isHigh
        ? '#EA580C'
        : inc.severity === 'MEDIUM'
        ? '#D97706'
        : '#2563EB';

      const customIcon = L.divIcon({
        className: 'custom-incident-marker',
        html: `
          <div style="
            width: 28px;
            height: 28px;
            background-color: ${color};
            border: 2px solid ${isVerified ? '#0D9488' : '#FFFFFF'};
            border-radius: 50%;
            box-shadow: 0 4px 10px rgba(15, 23, 42, 0.4);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 11px;
            font-weight: 800;
            font-family: system-ui, sans-serif;
            cursor: pointer;
          ">
            ${isCritical ? '!' : inc.incidentType ? escapeHtml(inc.incidentType[0]) : 'E'}
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([inc.latitude!, inc.longitude!], {
        icon: customIcon,
      }).addTo(layerGroup);

      const safeDescription = escapeHtml(
        inc.description.length > 90
          ? `${inc.description.substring(0, 90)}...`
          : inc.description
      );
      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      popupContent.style.padding = '6px';
      popupContent.style.minWidth = '220px';
      popupContent.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
          <span style="font-size: 13px; font-weight: 800; color: #0F172A;">
            ${escapeHtml(inc.incidentType)}${inc.reportKind === 'QUICK_SOS' ? ' (SOS)' : ''}
          </span>
          <span style="font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px; background: ${color}20; color: ${color};">
            ${escapeHtml(inc.severity)}
          </span>
        </div>
        <div style="font-size: 11px; font-family: monospace; color: #64748B; margin-bottom: 6px;">
          ID: ${escapeHtml(inc.id.substring(0, 18))}...
        </div>
        <div style="font-size: 11px; color: #334155; margin-bottom: 6px;">
          <strong>Status:</strong> ${escapeHtml(inc.status)} • <strong>Verif:</strong> ${escapeHtml(inc.verificationStatus)}
        </div>
        <div style="font-size: 11px; color: #475569; margin-bottom: 10px; line-height: 1.4;">
          ${safeDescription}
        </div>
        <button data-action="view-details" style="
          width: 100%;
          background: #2563EB;
          color: white;
          border: none;
          padding: 8px 12px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          text-align: center;
          transition: background 0.15s ease;
        ">
          View Incident Details
        </button>
      `;

      popupContent
        .querySelector('[data-action="view-details"]')
        ?.addEventListener('click', () => {
          onSelectIncidentRef.current?.(inc);
        });

      marker.bindPopup(popupContent);
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !mapContainerRef.current) return;
    let cancelled = false;

    import('leaflet').then((L) => {
      if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;
      leafletRef.current = L;

      const map = L.map(mapContainerRef.current, {
        zoomControl: true,
      }).setView([28.6139, 77.209], 12);
      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      renderLayers.current();
    });

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        layerGroupRef.current = null;
      }
      hasCenteredRef.current = false;
    };
  }, []);

  useEffect(() => {
    renderLayers.current();
  }, [mappedIncidents, roadClosures, mappedTeams, mappedCitizens]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '620px',
        borderRadius: '10px',
        overflow: 'hidden',
        border: '1px solid #E2E8F0',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
      }}
    >
      {/* Warning Banner for Unmapped Incidents */}
      {unmappedCount > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            zIndex: 1000,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
            padding: '8px 14px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>Warning:</span>
          <span>
            {unmappedCount} incident(s) with missing or default (0, 0) coordinates not plotted on tactical map.
          </span>
        </div>
      )}

      {/* Map Container */}
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#EEF2F7',
        }}
      />

      {/* Modern EOC Marker Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          left: 18,
          zIndex: 1000,
          background: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(8px)',
          padding: '12px 16px',
          borderRadius: '8px',
          border: '1px solid #CBD5E1',
          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
          fontSize: '11px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          lineHeight: '1.6',
          minWidth: '190px',
        }}
      >
        <div
          style={{
            fontWeight: 800,
            marginBottom: '6px',
            color: '#0F172A',
            letterSpacing: '0.4px',
            fontSize: '11px',
            textTransform: 'uppercase',
            borderBottom: '1px solid #E2E8F0',
            paddingBottom: '4px',
          }}
        >
          Tactical Map Legend ({mappedIncidents.length} incidents, {mappedTeams.length} teams, {mappedCitizens.length} citizens)
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#E53935' }} />
          <span style={{ color: '#334155', fontWeight: 500 }}>Critical Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#EA580C' }} />
          <span style={{ color: '#334155', fontWeight: 500 }}>High Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#D97706' }} />
          <span style={{ color: '#334155', fontWeight: 500 }}>Medium Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#2563EB' }} />
          <span style={{ color: '#334155', fontWeight: 500 }}>Low Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', paddingTop: '4px', borderTop: '1px dashed #E2E8F0' }}>
          <span style={{ width: 12, height: 12, borderRadius: '50%', border: '2px solid #0D9488', background: '#F0FDFA' }} />
          <span style={{ color: '#0D9488', fontWeight: 700 }}>Verified Report</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 12, height: 12, borderRadius: '3px', background: '#059669' }} />
          <span style={{ color: '#065F46', fontWeight: 600 }}>Rescue Team GPS</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#6366F1' }} />
          <span style={{ color: '#4338CA', fontWeight: 600 }}>Citizen Live Position</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: 12, height: 8, background: '#FEE2E2', border: '1px solid #E53935', borderRadius: '2px' }} />
          <span style={{ color: '#991B1B', fontWeight: 500 }}>Active Road Closure</span>
        </div>
      </div>
    </div>
  );
}
