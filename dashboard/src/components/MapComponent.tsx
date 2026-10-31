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
      !isNaN(inc.longitude)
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

      const map = L.map(mapContainerRef.current!).setView(
        [centerLat, centerLng],
        13
      );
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
          ? '#E53E3E'
          : isHigh
          ? '#DD6B20'
          : inc.severity === 'MEDIUM'
          ? '#D69E2E'
          : '#3182CE';

        const customIcon = L.divIcon({
          className: 'custom-incident-marker',
          html: `
            <div style="
              width: 26px;
              height: 26px;
              background-color: ${color};
              border: 2px solid ${isVerified ? '#38A169' : '#FFFFFF'};
              border-radius: 50%;
              box-shadow: 0 2px 5px rgba(0,0,0,0.4);
              display: flex;
              align-items: center;
              justify-content: center;
              color: white;
              font-size: 11px;
              font-weight: bold;
            ">
              ${isCritical ? '!' : inc.incidentType[0]}
            </div>
          `,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });

        const marker = L.marker([inc.latitude!, inc.longitude!], {
          icon: customIcon,
        }).addTo(map);

        const popupContent = document.createElement('div');
        popupContent.style.fontFamily = 'system-ui, sans-serif';
        popupContent.style.padding = '4px';
        popupContent.innerHTML = `
          <div style="font-size: 13px; font-weight: bold; color: #1A202C;">
            ${inc.incidentType} (${inc.severity})
          </div>
          <div style="font-size: 11px; color: #718096; margin-top: 2px;">
            ID: ${inc.id.substring(0, 18)}...
          </div>
          <div style="font-size: 11px; margin-top: 4px;">
            <strong>Status:</strong> ${inc.status} | <strong>Verif:</strong> ${inc.verificationStatus}
          </div>
          <div style="font-size: 11px; color: #4A5568; margin-top: 6px; line-height: 1.3;">
            ${inc.description.length > 90 ? inc.description.substring(0, 90) + '...' : inc.description}
          </div>
          <button id="view-details-${inc.id}" style="
            margin-top: 8px;
            width: 100%;
            background: #2B6CB0;
            color: white;
            border: none;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 11px;
            cursor: pointer;
          ">
            View Details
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
            color: '#E53E3E',
            fillColor: '#FEB2B2',
            fillOpacity: 0.35,
            radius: closure.radiusMeters || 200,
          })
            .addTo(map)
            .bindPopup(`
              <div style="font-family: system-ui; font-size: 12px;">
                <strong>⚠️ Road Closure:</strong> ${closure.locationDescription}<br/>
                <span style="color: #718096; font-size: 10px;">Status: ${closure.status}</span>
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
    <div style={{ position: 'relative', width: '100%', height: '560px' }}>
      {/* Warning Banner for Unmapped Incidents */}
      {unmappedCount > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            zIndex: 1000,
            background: '#FFF5F5',
            border: '1px solid #FEB2B2',
            color: '#C53030',
            padding: '6px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 500,
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          }}
        >
          ⚠️ {unmappedCount} incident(s) without valid GPS coordinates not shown on map.
        </div>
      )}

      {/* Map Container */}
      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '8px',
          border: '1px solid #E2E8F0',
        }}
      />

      {/* Marker Legend (§6 Page 3 requirement) */}
      <div
        style={{
          position: 'absolute',
          bottom: 16,
          left: 16,
          zIndex: 1000,
          background: 'rgba(255, 255, 255, 0.95)',
          padding: '10px 14px',
          borderRadius: '8px',
          border: '1px solid #CBD5E0',
          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          fontSize: '11px',
          fontFamily: 'system-ui, sans-serif',
          lineHeight: '1.5',
        }}
      >
        <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#2D3748' }}>
          Map Legend
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#E53E3E' }} />
          <span>Critical Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#DD6B20' }} />
          <span>High Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#D69E2E' }} />
          <span>Medium Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#3182CE' }} />
          <span>Low Severity</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
          <span style={{ width: 12, height: 12, borderRadius: '50%', border: '2px solid #38A169', background: '#C6F6D5' }} />
          <span>Verified Authority Report</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: 12, height: 8, background: '#FEB2B2', border: '1px solid #E53E3E' }} />
          <span>Active Road Closure</span>
        </div>
      </div>
    </div>
  );
}
