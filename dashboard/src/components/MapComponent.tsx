'use client';

import React, { useEffect, useRef } from 'react';
import { IncidentReport, RoadClosure } from '../types';

interface MapComponentProps {
  incidents: IncidentReport[];
  roadClosures?: RoadClosure[];
  onSelectIncident?: (incident: IncidentReport) => void;
}

export default function MapComponent({
  incidents,
  roadClosures = [],
  onSelectIncident,
}: MapComponentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);

  const mappedIncidents = incidents.filter(
    (inc) =>
      typeof inc.latitude === 'number' &&
      !isNaN(inc.latitude) &&
      typeof inc.longitude === 'number' &&
      !isNaN(inc.longitude) &&
      !(inc.latitude === 0 && inc.longitude === 0) &&
      inc.latitude >= -90 &&
      inc.latitude <= 90 &&
      inc.longitude >= -180 &&
      inc.longitude <= 180
  );

  const unmappedCount = incidents.length - mappedIncidents.length;

  useEffect(() => {
    if (typeof window === 'undefined' || !mapContainerRef.current) return;

    // Dynamically import Leaflet in browser only
    import('leaflet').then((L) => {
      // Clean up previous instance if exists
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      // Default center: First incident with coordinates or Delhi (28.6139, 77.2090)
      const centerLat = mappedIncidents[0]?.latitude ?? 28.6139;
      const centerLng = mappedIncidents[0]?.longitude ?? 77.209;

      const map = L.map(mapContainerRef.current!, {
        zoomControl: true,
      }).setView([centerLat, centerLng], 13);
      mapInstanceRef.current = map;

      // Standard OpenStreetMap tiles with attribution
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      // Add Incident Markers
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
              ${isCritical ? '!' : inc.incidentType ? inc.incidentType[0] : 'E'}
            </div>
          `,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([inc.latitude!, inc.longitude!], {
          icon: customIcon,
        }).addTo(map);

        const popupContent = document.createElement('div');
        popupContent.style.fontFamily = 'system-ui, -apple-system, sans-serif';
        popupContent.style.padding = '6px';
        popupContent.style.minWidth = '220px';
        popupContent.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-size: 13px; font-weight: 800; color: #0F172A;">
              ${inc.incidentType}
            </span>
            <span style="font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px; background: ${color}20; color: ${color};">
              ${inc.severity}
            </span>
          </div>
          <div style="font-size: 11px; font-family: monospace; color: #64748B; margin-bottom: 6px;">
            ID: ${inc.id.substring(0, 18)}...
          </div>
          <div style="font-size: 11px; color: #334155; margin-bottom: 6px;">
            <strong>Status:</strong> ${inc.status} • <strong>Verif:</strong> ${inc.verificationStatus}
          </div>
          <div style="font-size: 11px; color: #475569; margin-bottom: 10px; line-height: 1.4;">
            ${inc.description.length > 90 ? inc.description.substring(0, 90) + '...' : inc.description}
          </div>
          <button id="view-details-${inc.id}" style="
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
            View Incident Details ➔
          </button>
        `;

        popupContent
          .querySelector(`#view-details-${inc.id}`)
          ?.addEventListener('click', () => {
            if (onSelectIncident) {
              onSelectIncident(inc);
            }
          });

        marker.bindPopup(popupContent);
      });

      // Add Road Closure Overlays if present
      roadClosures.forEach((closure) => {
        if (closure.latitude && closure.longitude) {
          L.circle([closure.latitude, closure.longitude], {
            color: '#E53935',
            fillColor: '#FEE2E2',
            fillOpacity: 0.4,
            weight: 2,
            radius: closure.radiusMeters || 200,
          })
            .addTo(map)
            .bindPopup(`
              <div style="font-family: system-ui, sans-serif; font-size: 12px; padding: 4px;">
                <div style="font-weight: 800; color: #991B1B; margin-bottom: 2px;">
                  ⚠️ Active Road Hazard
                </div>
                <div style="color: #1E293B; margin-bottom: 4px;">
                  ${closure.locationDescription}
                </div>
                <div style="font-size: 10px; color: #64748B;">
                  Status: ${closure.status} • Reported: ${new Date(closure.reportedAt).toLocaleTimeString()}
                </div>
              </div>
            `);
        }
      });
    });

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [incidents, roadClosures, mappedIncidents, onSelectIncident]);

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
          <span>⚠️</span>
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
          minWidth: '180px',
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
          Tactical Map Legend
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
          <span style={{ width: 12, height: 8, background: '#FEE2E2', border: '1px solid #E53935', borderRadius: '2px' }} />
          <span style={{ color: '#991B1B', fontWeight: 500 }}>Active Road Closure</span>
        </div>
      </div>
    </div>
  );
}
