'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  IncidentReport,
  WeatherAlert,
  RoadClosure,
  RescueTeam,
  RescueAssignment,
  UserRole,
} from '../types';
import {
  getIncidents,
  getWeatherAlerts,
  getRoadClosures,
  getRescueTeams,
  getRescueAssignments,
  loginAsRole,
  getCurrentSession,
} from '../lib/api';
import {
  StatusBadge,
  VerificationBadge,
  FreshnessBadge,
  SeverityBadge,
} from '../components/Badges';
import IncidentDetailModal from '../components/IncidentDetailModal';

// Dynamically import MapComponent to disable server-side rendering for Leaflet
const DynamicMap = dynamic(() => import('../components/MapComponent'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: '560px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#EDF2F7',
        color: '#718096',
        borderRadius: '8px',
      }}
    >
      Loading Interactive Map...
    </div>
  ),
});

type TabType = 'overview' | 'incidents' | 'map' | 'teams' | 'weather_roads';

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>('OPERATOR');
  const [currentUserName, setCurrentUserName] = useState('Demo Emergency Operator');

  // Core Data State
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [weatherAlerts, setWeatherAlerts] = useState<WeatherAlert[]>([]);
  const [roadClosures, setRoadClosures] = useState<RoadClosure[]>([]);
  const [rescueTeams, setRescueTeams] = useState<RescueTeam[]>([]);
  const [rescueAssignments, setRescueAssignments] = useState<RescueAssignment[]>([]);

  // UI state
  const [isLoading, setIsLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentReport | null>(null);

  // Filters state (§6 Page 2)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Load all dashboard data
  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const [incRes, weatherRes, roadRes, teamsRes, assignRes] =
        await Promise.all([
          getIncidents(),
          getWeatherAlerts(),
          getRoadClosures(),
          getRescueTeams(),
          getRescueAssignments(),
        ]);

      setIncidents(incRes.incidents);
      setWeatherAlerts(weatherRes.alerts);
      setRoadClosures(roadRes.closures);
      setRescueTeams(teamsRes.teams);
      setRescueAssignments(assignRes.assignments);

      setIsLiveConnected(incRes.isLive);
      setLastRefreshedAt(new Date().toLocaleTimeString());
    } catch (e: any) {
      setErrorMessage(e?.message || 'Error communicating with backend API.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial load and authentication session init
  useEffect(() => {
    const existing = getCurrentSession();
    if (existing) {
      setCurrentUserRole(existing.user.role);
      setCurrentUserName(existing.user.displayName);
    } else {
      // Default to OPERATOR session
      loginAsRole('OPERATOR').then((res) => {
        if (res.session) {
          setCurrentUserRole(res.session.user.role);
          setCurrentUserName(res.session.user.displayName);
        }
      });
    }

    loadDashboardData();
  }, [loadDashboardData]);

  const handleRoleChange = async (role: UserRole) => {
    const res = await loginAsRole(role as any);
    if (res.session) {
      setCurrentUserRole(res.session.user.role);
      setCurrentUserName(res.session.user.displayName);
    }
  };

  // Filtered incidents calculation
  const filteredIncidents = incidents.filter((inc) => {
    if (filterType !== 'ALL' && inc.incidentType !== filterType) return false;
    if (filterSeverity !== 'ALL' && inc.severity !== filterSeverity) return false;
    if (filterStatus !== 'ALL' && inc.status !== filterStatus) return false;
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase();
      const matchDesc = inc.description.toLowerCase().includes(q);
      const matchId = inc.id.toLowerCase().includes(q);
      const matchType = inc.incidentType.toLowerCase().includes(q);
      if (!matchDesc && !matchId && !matchType) return false;
    }
    return true;
  });

  // Priority 1 KPIs
  const totalReports = incidents.length;
  const awaitingReview = incidents.filter(
    (i) => i.status === 'RECEIVED' || i.status === 'UNDER_REVIEW'
  ).length;
  const verifiedActive = incidents.filter(
    (i) =>
      i.verificationStatus === 'VERIFIED' &&
      (i.status === 'VERIFIED' ||
        i.status === 'ASSIGNED' ||
        i.status === 'IN_PROGRESS')
  ).length;
  const criticalHighCount = incidents.filter(
    (i) => i.severity === 'CRITICAL' || i.severity === 'HIGH'
  ).length;
  const deployedTeamsCount = rescueTeams.filter(
    (t) => t.status === 'DISPATCHED'
  ).length;
  const activeAlertsCount = weatherAlerts.filter(
    (a) => a.status === 'ACTIVE'
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Top Header */}
      <header
        style={{
          backgroundColor: '#0F172A',
          color: 'white',
          padding: '12px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '20px' }}>🚨</span>
            <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 700, letterSpacing: '-0.3px' }}>
              Disaster Management & Rescue Coordination
            </h1>
            <span
              style={{
                fontSize: '11px',
                background: '#334155',
                color: '#94A3B8',
                padding: '2px 8px',
                borderRadius: '4px',
                fontWeight: 600,
              }}
            >
              MEMBER 5 DASHBOARD
            </span>
          </div>
          <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>
            Government Command Center • Authorized Operations Interface
          </div>
        </div>

        {/* Right side status & controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Live vs Mock indicator */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              padding: '4px 10px',
              borderRadius: '20px',
              background: isLiveConnected ? '#064E3B' : '#78350F',
              color: isLiveConnected ? '#6EE7B7' : '#FCD34D',
              border: `1px solid ${isLiveConnected ? '#059669' : '#D97706'}`,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: isLiveConnected ? '#10B981' : '#F59E0B',
              }}
            />
            {isLiveConnected ? 'Connected to Backend API' : 'Simulated Data (Backend Unreachable)'}
          </div>

          {/* Role selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            <span style={{ color: '#94A3B8' }}>User:</span>
            <select
              value={currentUserRole}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              style={{
                background: '#1E293B',
                color: 'white',
                border: '1px solid #475569',
                padding: '4px 8px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <option value="OPERATOR">OPERATOR (Field Dispatch)</option>
              <option value="ADMIN">ADMIN (Full Authority)</option>
              <option value="CITIZEN">CITIZEN (Read Only)</option>
            </select>
          </div>

          <button
            onClick={loadDashboardData}
            style={{
              background: '#2563EB',
              color: 'white',
              border: 'none',
              padding: '6px 14px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Refresh
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div style={{ display: 'flex', flex: 1 }}>
        {/* Navigation Sidebar */}
        <aside
          style={{
            width: '230px',
            backgroundColor: 'white',
            borderRight: '1px solid #E2E8F0',
            padding: '20px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <button
            onClick={() => setActiveTab('overview')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'overview' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'overview' ? '#1D4ED8' : '#475569',
              fontWeight: activeTab === 'overview' ? 700 : 500,
              fontSize: '13px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span>📊</span> Overview Summary
          </button>

          <button
            onClick={() => setActiveTab('incidents')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'incidents' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'incidents' ? '#1D4ED8' : '#475569',
              fontWeight: activeTab === 'incidents' ? 700 : 500,
              fontSize: '13px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span>📋</span> Incidents List
            </div>
            {totalReports > 0 && (
              <span
                style={{
                  background: activeTab === 'incidents' ? '#DBEAFE' : '#F1F5F9',
                  color: activeTab === 'incidents' ? '#1E40AF' : '#64748B',
                  padding: '2px 6px',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
              >
                {totalReports}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('map')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'map' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'map' ? '#1D4ED8' : '#475569',
              fontWeight: activeTab === 'map' ? 700 : 500,
              fontSize: '13px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span>🗺️</span> Interactive Live Map
          </button>

          <button
            onClick={() => setActiveTab('teams')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'teams' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'teams' ? '#1D4ED8' : '#475569',
              fontWeight: activeTab === 'teams' ? 700 : 500,
              fontSize: '13px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span>🚑</span> Rescue Coordination
          </button>

          <button
            onClick={() => setActiveTab('weather_roads')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'weather_roads' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'weather_roads' ? '#1D4ED8' : '#475569',
              fontWeight: activeTab === 'weather_roads' ? 700 : 500,
              fontSize: '13px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span>⛈️</span> Weather & Road Status
          </button>

          <div
            style={{
              marginTop: 'auto',
              padding: '12px',
              borderRadius: '8px',
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              fontSize: '11px',
              color: '#64748B',
              lineHeight: '1.4',
            }}
          >
            <strong>Operational Rule:</strong>
            <div style={{ marginTop: '4px' }}>
              Unverified reports must never be treated as verified incidents. Status changes require authorized verification.
            </div>
            <div style={{ marginTop: '6px', fontSize: '10px', color: '#94A3B8' }}>
              Refreshed: {lastRefreshedAt || 'Just now'}
            </div>
          </div>
        </aside>

        {/* Content Area */}
        <main style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
          {errorMessage && (
            <div
              style={{
                backgroundColor: '#FEF2F2',
                color: '#B91C1C',
                padding: '12px 16px',
                borderRadius: '8px',
                border: '1px solid #FCA5A5',
                marginBottom: '20px',
                fontSize: '13px',
              }}
            >
              ⚠️ {errorMessage}
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 16px 0', color: '#0F172A' }}>
                Operational Situation Overview (Priority 1)
              </h2>

              {/* KPI Cards Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '16px',
                  marginBottom: '24px',
                }}
              >
                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
                    TOTAL REPORTS
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', marginTop: '6px' }}>
                    {totalReports}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>
                    Received from citizen mobile clients
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#D97706', fontWeight: 600 }}>
                    AWAITING REVIEW
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#D97706', marginTop: '6px' }}>
                    {awaitingReview}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>
                    Unverified citizen reports
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#059669', fontWeight: 600 }}>
                    VERIFIED ACTIVE
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#059669', marginTop: '6px' }}>
                    {verifiedActive}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>
                    Confirmed by authorities
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#DC2626', fontWeight: 600 }}>
                    CRITICAL / HIGH SEVERITY
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#DC2626', marginTop: '6px' }}>
                    {criticalHighCount}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>
                    Urgent action required
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#7C3AED', fontWeight: 600 }}>
                    RESCUE TEAMS DEPLOYED
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#7C3AED', marginTop: '6px' }}>
                    {deployedTeamsCount}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>
                    Active field teams dispatched
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '16px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}
                >
                  <div style={{ fontSize: '12px', color: '#2563EB', fontWeight: 600 }}>
                    WEATHER WARNINGS
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#2563EB', marginTop: '6px' }}>
                    {activeAlertsCount}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '4px' }}>
                    Official alerts active
                  </div>
                </div>
              </div>

              {/* Two Column Layout: Recent Critical Incidents & Active Weather Warnings */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '18px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Recent Incoming Emergency Reports
                    </h3>
                    <button
                      onClick={() => setActiveTab('incidents')}
                      style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '12px', cursor: 'pointer', fontWeight: 600 }}
                    >
                      View All ➔
                    </button>
                  </div>

                  {incidents.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#94A3B8', padding: '16px 0' }}>
                      No incidents reported yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {incidents.slice(0, 4).map((inc) => (
                        <div
                          key={inc.id}
                          onClick={() => setSelectedIncident(inc)}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '6px',
                            border: '1px solid #F1F5F9',
                            backgroundColor: '#F8FAFC',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span style={{ fontSize: '12px', fontWeight: 700 }}>{inc.incidentType}</span>
                              <SeverityBadge severity={inc.severity} />
                              <VerificationBadge status={inc.verificationStatus} />
                            </div>
                            <span style={{ fontSize: '11px', color: '#64748B' }}>
                              {new Date(inc.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {inc.description}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  style={{
                    backgroundColor: 'white',
                    padding: '18px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Active Weather Warnings (IMD / External)
                    </h3>
                    <button
                      onClick={() => setActiveTab('weather_roads')}
                      style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '12px', cursor: 'pointer', fontWeight: 600 }}
                    >
                      View All ➔
                    </button>
                  </div>

                  {weatherAlerts.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#94A3B8', padding: '16px 0' }}>
                      No active weather alerts reported.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {weatherAlerts.slice(0, 3).map((alert) => (
                        <div
                          key={alert.id}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '6px',
                            border: '1px solid #FEE2E2',
                            backgroundColor: '#FEF2F2',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#991B1B' }}>
                              {alert.headline || `${alert.alertType} Alert`}
                            </span>
                            <span style={{ fontSize: '10px', background: '#F87171', color: 'white', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                              {alert.severity}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#7F1D1D', marginTop: '4px' }}>
                            {alert.description || alert.areaDescription}
                          </div>
                          <div style={{ fontSize: '10px', color: '#B91C1C', marginTop: '4px' }}>
                            Source: {alert.source} • Valid until {new Date(alert.expiresAt).toLocaleTimeString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INCIDENT MANAGEMENT */}
          {activeTab === 'incidents' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: '#0F172A' }}>
                  Incident Operations & Verification (Priority 2)
                </h2>
                <div style={{ fontSize: '12px', color: '#64748B' }}>
                  Showing {filteredIncidents.length} of {incidents.length} incident reports
                </div>
              </div>

              {/* Search & Filters Controls */}
              <div
                style={{
                  backgroundColor: 'white',
                  padding: '14px',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  marginBottom: '16px',
                }}
              >
                <input
                  type="text"
                  placeholder="Search by ID, keyword, or type..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    flex: '1 1 200px',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E0',
                    fontSize: '13px',
                  }}
                />

                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E0',
                    fontSize: '12px',
                    background: 'white',
                  }}
                >
                  <option value="ALL">All Types</option>
                  <option value="FLOOD">FLOOD</option>
                  <option value="FIRE">FIRE</option>
                  <option value="EARTHQUAKE">EARTHQUAKE</option>
                  <option value="BUILDING_COLLAPSE">BUILDING COLLAPSE</option>
                  <option value="ROAD_BLOCKAGE">ROAD BLOCKAGE</option>
                  <option value="OTHER">OTHER</option>
                </select>

                <select
                  value={filterSeverity}
                  onChange={(e) => setFilterSeverity(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E0',
                    fontSize: '12px',
                    background: 'white',
                  }}
                >
                  <option value="ALL">All Severities</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E0',
                    fontSize: '12px',
                    background: 'white',
                  }}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="RECEIVED">RECEIVED</option>
                  <option value="UNDER_REVIEW">UNDER REVIEW</option>
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="ASSIGNED">ASSIGNED</option>
                  <option value="IN_PROGRESS">IN PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>

                {(filterType !== 'ALL' || filterSeverity !== 'ALL' || filterStatus !== 'ALL' || searchQuery) && (
                  <button
                    onClick={() => {
                      setFilterType('ALL');
                      setFilterSeverity('ALL');
                      setFilterStatus('ALL');
                      setSearchQuery('');
                    }}
                    style={{
                      background: '#F1F5F9',
                      border: '1px solid #CBD5E0',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      color: '#475569',
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              {/* Incidents Table */}
              <div
                style={{
                  backgroundColor: 'white',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  overflow: 'hidden',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                }}
              >
                {filteredIncidents.length === 0 ? (
                  <div style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                    No incident reports match your selected criteria.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B' }}>
                        <th style={{ padding: '10px 14px' }}>ID / Type</th>
                        <th style={{ padding: '10px 14px' }}>Severity</th>
                        <th style={{ padding: '10px 14px' }}>Description</th>
                        <th style={{ padding: '10px 14px' }}>Coordinates</th>
                        <th style={{ padding: '10px 14px' }}>Status</th>
                        <th style={{ padding: '10px 14px' }}>Verification</th>
                        <th style={{ padding: '10px 14px' }}>Freshness</th>
                        <th style={{ padding: '10px 14px' }}>Reported</th>
                        <th style={{ padding: '10px 14px', textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredIncidents.map((inc) => (
                        <tr
                          key={inc.id}
                          style={{ borderBottom: '1px solid #F1F5F9', cursor: 'pointer' }}
                          onClick={() => setSelectedIncident(inc)}
                        >
                          <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                            <div style={{ color: '#0F172A' }}>{inc.incidentType}</div>
                            <div style={{ fontSize: '10px', color: '#94A3B8', fontFamily: 'monospace' }}>
                              {inc.id.substring(0, 16)}...
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <SeverityBadge severity={inc.severity} />
                          </td>
                          <td style={{ padding: '12px 14px', maxWidth: '240px', color: '#334155' }}>
                            <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {inc.description}
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '11px', color: '#475569' }}>
                            {inc.latitude != null && inc.longitude != null
                              ? `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`
                              : <span style={{ color: '#DC2626' }}>None</span>}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <StatusBadge status={inc.status} />
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <VerificationBadge status={inc.verificationStatus} />
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <FreshnessBadge freshness={inc.freshness} />
                          </td>
                          <td style={{ padding: '12px 14px', color: '#64748B', whiteSpace: 'nowrap' }}>
                            {new Date(inc.createdAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIncident(inc);
                              }}
                              style={{
                                backgroundColor: '#EFF6FF',
                                color: '#1D4ED8',
                                border: '1px solid #BFDBFE',
                                padding: '4px 8px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LIVE MAP */}
          {activeTab === 'map' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: '#0F172A' }}>
                  Interactive Incident & Hazard Map (Priority 3)
                </h2>
                <div style={{ fontSize: '12px', color: '#64748B' }}>
                  Mapping active verified/unverified incidents & recorded road closures
                </div>
              </div>

              <DynamicMap
                incidents={incidents}
                roadClosures={roadClosures}
                onSelectIncident={(inc) => setSelectedIncident(inc)}
              />
            </div>
          )}

          {/* TAB 4: RESCUE TEAMS */}
          {activeTab === 'teams' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0, color: '#0F172A' }}>
                  Rescue Team Coordination (Priority 4)
                </h2>
              </div>

              {/* Grid: Rescue Teams & Assignments */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                {/* Registered Rescue Teams */}
                <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                    Registered Rescue Units
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {rescueTeams.map((team) => (
                      <div
                        key={team.id}
                        style={{
                          padding: '12px',
                          borderRadius: '6px',
                          border: '1px solid #F1F5F9',
                          backgroundColor: '#F8FAFC',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px', color: '#0F172A' }}>{team.name}</div>
                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                            Type: {team.teamType} • Base: {team.baseLocation || 'Central Depot'}
                          </div>
                          {team.contactInfo && (
                            <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                              Contact: {team.contactInfo}
                            </div>
                          )}
                        </div>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: '12px',
                            fontSize: '11px',
                            fontWeight: 700,
                            backgroundColor: team.status === 'AVAILABLE' ? '#D1FAE5' : '#FEF3C7',
                            color: team.status === 'AVAILABLE' ? '#065F46' : '#92400E',
                          }}
                        >
                          {team.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Active Assignments */}
                <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                    Active Field Assignments
                  </h3>
                  {rescueAssignments.length === 0 ? (
                    <div style={{ color: '#94A3B8', fontSize: '13px', padding: '16px 0' }}>
                      No active team assignments. Open an incident in the Incident Management tab to dispatch a team.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {rescueAssignments.map((assign) => (
                        <div
                          key={assign.id}
                          style={{
                            padding: '12px',
                            borderRadius: '6px',
                            border: '1px solid #E2E8F0',
                            backgroundColor: '#F8FAFC',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 700, fontSize: '12px', color: '#1E293B' }}>
                              Assignment ID: {assign.id.substring(0, 16)}...
                            </span>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                                backgroundColor: '#E0E7FF',
                                color: '#3730A3',
                              }}
                            >
                              {assign.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>
                            Incident: {assign.incidentId} | Team: {assign.teamId}
                          </div>
                          {assign.notes && (
                            <div style={{ fontSize: '11px', color: '#334155', marginTop: '4px', fontStyle: 'italic' }}>
                              Notes: {assign.notes}
                            </div>
                          )}
                          <div style={{ fontSize: '10px', color: '#94A3B8', marginTop: '4px' }}>
                            Assigned: {new Date(assign.assignedAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: WEATHER & ROADS */}
          {activeTab === 'weather_roads' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 16px 0', color: '#0F172A' }}>
                Weather Warnings & Road Hazards (Priority 5)
              </h2>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                {/* Weather Alerts List */}
                <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                    External Weather Alerts ({weatherAlerts.length})
                  </h3>
                  {weatherAlerts.map((w) => (
                    <div
                      key={w.id}
                      style={{
                        padding: '12px',
                        borderRadius: '6px',
                        border: '1px solid #FEE2E2',
                        backgroundColor: '#FEF2F2',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '13px', color: '#991B1B' }}>
                          {w.headline || `${w.alertType} Warning`}
                        </span>
                        <span style={{ background: '#DC2626', color: 'white', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                          {w.severity}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#7F1D1D', marginTop: '6px' }}>
                        {w.description}
                      </div>
                      <div style={{ fontSize: '11px', color: '#B91C1C', marginTop: '4px' }}>
                        Coverage: {w.coverage || w.areaDescription || 'General Area'}
                      </div>
                      <div style={{ fontSize: '10px', color: '#991B1B', marginTop: '6px' }}>
                        Provider: {w.source} • Issued: {new Date(w.issuedAt).toLocaleString()} • Expires: {new Date(w.expiresAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Road Closures List */}
                <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                    Active Road Blockages & Closures ({roadClosures.length})
                  </h3>
                  {roadClosures.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        padding: '12px',
                        borderRadius: '6px',
                        border: '1px solid #FED7AA',
                        backgroundColor: '#FFF7ED',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '13px', color: '#9A3412' }}>
                          ⛔ {r.locationDescription}
                        </span>
                        <span style={{ background: '#EA580C', color: 'white', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 700 }}>
                          {r.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#7C2D12', marginTop: '4px' }}>
                        Coordinates: {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)} (Radius: {r.radiusMeters}m)
                      </div>
                      <div style={{ fontSize: '10px', color: '#9A3412', marginTop: '4px' }}>
                        Reported: {new Date(r.reportedAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Incident Detail & Status Transition Modal */}
      {selectedIncident && (
        <IncidentDetailModal
          incident={selectedIncident}
          currentUserRole={currentUserRole}
          onClose={() => setSelectedIncident(null)}
          onStatusUpdated={() => {
            loadDashboardData();
          }}
        />
      )}
    </div>
  );
}
