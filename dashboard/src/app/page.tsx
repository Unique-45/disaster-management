'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
  IncidentReport,
  WeatherAlert,
  RoadClosure,
  RescueTeam,
  RescueAssignment,
  UserRole,
  LiveCitizenLocation,
  LiveRescueTeamLocation,
} from '../types';
import {
  getIncidents,
  getIncidentById,
  getWeatherAlerts,
  getRoadClosures,
  getRescueTeams,
  getRescueAssignments,
  getLiveLocations,
  subscribeRealtimeStream,
  signIn,
  signOut,
  getCurrentSession,
  request,
} from '../lib/api';
import {
  StatusBadge,
  VerificationBadge,
  FreshnessBadge,
  SeverityBadge,
} from '../components/Badges';
import IncidentDetailModal from '../components/IncidentDetailModal';
import AuthoritySignIn from '../components/AuthoritySignIn';
import GroundReportDesk from '../components/GroundReportDesk';
import DisasterAlertDesk from '../components/DisasterAlertDesk';
import CommunicationInbox from '../components/CommunicationInbox';
import ReliefExercises from '../components/ReliefExercises';
import CommunityDesk from '../components/CommunityDesk';
import { AccountDirectory, CreateTeam } from '../components/OperationsDesk';
import FacultyModels from '../components/FacultyModels';
import IntelligenceExercises from '../components/IntelligenceExercises';
import MissingPersonExercises from '../components/MissingPersonExercises';

// Professional SVG Icons
const Icons = {
  Overview: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9" rx="1" />
      <rect x="14" y="3" width="7" height="5" rx="1" />
      <rect x="14" y="12" width="7" height="9" rx="1" />
      <rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  ),
  Incidents: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
    </svg>
  ),
  Map: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
      <line x1="8" y1="2" x2="8" y2="18" />
      <line x1="16" y1="6" x2="16" y2="22" />
    </svg>
  ),
  Teams: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87" />
      <path d="M16 3.13a4 4 0 010 7.75" />
    </svg>
  ),
  Weather: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.5 19H9a7 7 0 116.71-9h1.79a4.5 4.5 0 110 9z" />
    </svg>
  ),
  Refresh: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 4v6h-6" />
      <path d="M1 20v-6h6" />
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
    </svg>
  ),
  Search: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  Shield: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  Menu: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  ),
  User: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
};

// Dynamically import MapComponent to disable server-side rendering for Leaflet
const DynamicMap = dynamic(() => import('../components/MapComponent'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: '580px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F8FAFC',
        color: '#64748B',
        borderRadius: '8px',
        border: '1px solid #E2E8F0',
        gap: '12px',
      }}
    >
      <div
        style={{
          width: '32px',
          height: '32px',
          border: '3px solid #E2E8F0',
          borderTopColor: '#2563EB',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite',
        }}
      />
      <div style={{ fontSize: '13px', fontWeight: 600 }}>
        Loading Situational Map...
      </div>
    </div>
  ),
});

type TabType = 'overview' | 'incidents' | 'map' | 'teams' | 'weather_roads' | 'community' | 'relief' | 'predictions' | 'accounts' | 'disaster_alerts' | 'ground_reports';

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [session, setSession] = useState(getCurrentSession);
  const currentUserRole: UserRole = session?.user.role ?? 'CITIZEN';
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Core Data State
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [weatherFeedNotice, setWeatherFeedNotice] = useState<string>();
  const [weatherAlerts, setWeatherAlerts] = useState<WeatherAlert[]>([]);
  const [roadClosures, setRoadClosures] = useState<RoadClosure[]>([]);
  const [rescueTeams, setRescueTeams] = useState<RescueTeam[]>([]);
  const [rescueAssignments, setRescueAssignments] = useState<RescueAssignment[]>([]);
  const [liveTeams, setLiveTeams] = useState<LiveRescueTeamLocation[]>([]);
  const [liveCitizens, setLiveCitizens] = useState<LiveCitizenLocation[]>([]);
  const [streamState, setStreamState] = useState<'connected' | 'reconnecting' | 'disconnected'>('disconnected');

  // UI state
  const [isLoading, setIsLoading] = useState(true);
  const [liveStatus, setLiveStatus] = useState<{
    incidents: boolean;
    weather: boolean;
    roads: boolean;
    teams: boolean;
    assignments: boolean;
  }>({
    incidents: false,
    weather: false,
    roads: false,
    teams: false,
    assignments: false,
  });
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentReport | null>(null);

  const [incidentDetail, setIncidentDetail] = useState<{
    selection: IncidentReport;
    result: Awaited<ReturnType<typeof getIncidentById>>;
  } | null>(null);

  useEffect(() => {
    if (!selectedIncident || !session) return;
    let active = true;
    getIncidentById(selectedIncident.id).then(result => {
      if (active) setIncidentDetail({ selection: selectedIncident, result });
    });
    return () => { active = false; };
  }, [selectedIncident, session]);

  const detail = incidentDetail && incidentDetail.selection === selectedIncident ? incidentDetail.result : null;

  // Filters, sorting & pagination state (§6 Page 2)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState<'createdAt' | 'severity' | 'status'>('createdAt');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Load all dashboard data
  const loadDashboardData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const [incRes, weatherRes, roadRes, teamsRes, assignRes, liveLocRes] =
        await Promise.all([
          getIncidents({ limit: 100, includeLocations: true }),
          getWeatherAlerts(),
          getRoadClosures(),
          getRescueTeams(),
          getRescueAssignments(),
          getLiveLocations(),
        ]);

      setIncidents(incRes.incidents);
      setWeatherAlerts(weatherRes.alerts);
      setWeatherFeedNotice(weatherRes.error);
      setRoadClosures(roadRes.closures);
      setRescueTeams(teamsRes.teams);
      setRescueAssignments(assignRes.assignments);
      if (liveLocRes.isLive) {
        setLiveTeams(liveLocRes.data.rescueTeams);
        setLiveCitizens(liveLocRes.data.citizens);
      }

      setLiveStatus({
        incidents: incRes.isLive,
        weather: weatherRes.isLive,
        roads: roadRes.isLive,
        teams: teamsRes.isLive,
        assignments: assignRes.isLive,
      });
      setErrorMessage(incRes.error ?? assignRes.error ?? teamsRes.error ?? null);
      setSelectedIncident(current => current ? incRes.incidents.find(item => item.id === current.id) ?? null : null);
      setLastRefreshedAt(new Date().toLocaleTimeString());
    } catch (e: any) {
      setErrorMessage(e?.message || 'Error communicating with backend API.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    void loadDashboardData();

    const unsubscribe = subscribeRealtimeStream({
      token: session.token,
      onConnectionChange: setStreamState,
      onEvent: (event) => {
        if (event.type === 'location.rescue_team' || event.type === 'location.team') {
          const p = event.payload as unknown as LiveRescueTeamLocation;
          if (p?.teamId) {
            setLiveTeams((prev) => {
              const rest = prev.filter((item) => item.teamId !== p.teamId);
              return [...rest, p];
            });
            setRescueTeams((prev) =>
              prev.map((t) =>
                t.id === p.teamId
                  ? {
                      ...t,
                      availabilityStatus: p.availability,
                      status:
                        p.availability === 'BUSY'
                          ? 'DISPATCHED'
                          : p.availability === 'OFF_DUTY'
                          ? 'OFF_DUTY'
                          : 'AVAILABLE',
                      latitude: p.latitude,
                      longitude: p.longitude,
                      locationUpdatedAt: p.locationUpdatedAt,
                    }
                  : t
              )
            );
          }
          return;
        }
        if (event.type === 'location.citizen') {
          const p = event.payload as unknown as LiveCitizenLocation;
          if (p?.userId && typeof p.latitude === 'number' && typeof p.longitude === 'number') {
            setLiveCitizens((prev) => [
              p,
              ...prev.filter((item) => item.userId !== p.userId),
            ]);
          }
          return;
        }
        void loadDashboardData();
      },
    });

    const fallbackPoll = setInterval(() => {
      void loadDashboardData();
    }, 20_000);

    return () => {
      unsubscribe();
      clearInterval(fallbackPoll);
    };
  }, [session, loadDashboardData]);

  // Filtered incidents calculation
  const filteredIncidents = useMemo(() => {
    const severityRank: Record<string, number> = {
      CRITICAL: 4,
      HIGH: 3,
      MEDIUM: 2,
      LOW: 1,
      UNKNOWN: 0,
    };
    const filtered = incidents.filter((inc) => {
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
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'severity') {
        cmp = (severityRank[a.severity] ?? 0) - (severityRank[b.severity] ?? 0);
      } else if (sortBy === 'status') {
        cmp = a.status.localeCompare(b.status);
      } else {
        cmp = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [incidents, filterType, filterSeverity, filterStatus, searchQuery, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedIncidents = filteredIncidents.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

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
  const activeTeamsCount = new Set(rescueAssignments
    .filter(assignment => ['ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'].includes(assignment.status))
    .map(assignment => assignment.teamId)).size;
  const activeAlertsCount = weatherAlerts.filter(
    (a) => a.status === 'ACTIVE'
  ).length;

  // Transparent Connection Telemetry
  const liveCount = [
    liveStatus.incidents,
    liveStatus.weather,
    liveStatus.roads,
    liveStatus.teams,
    liveStatus.assignments,
  ].filter(Boolean).length;
  const isAllLive = liveCount === 5;
  const isNoneLive = liveCount === 0;

  if (!session) return <AuthoritySignIn surface="Admin" onSignIn={async (email, password) => {
    const result = await signIn(email, password);
    setSession(result.session);
    return result.error;
  }} />;

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: '#F8FAFC',
        color: '#0F172A',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <style>{`
        .resq-mobile-menu-btn { display: none; }
        .resq-sidebar-backdrop { display: none; }
        @media (max-width: 960px) {
          .resq-mobile-menu-btn { display: inline-flex !important; }
          .resq-sidebar {
            position: fixed !important;
            left: 0;
            top: 0;
            bottom: 0;
            transform: translateX(-100%);
            transition: transform 0.2s ease;
            z-index: 50 !important;
          }
          .resq-sidebar.open {
            transform: translateX(0);
          }
          .resq-sidebar-backdrop.open {
            display: block !important;
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.45);
            z-index: 45;
          }
        }
      `}</style>
      <div
        className={`resq-sidebar-backdrop ${isSidebarOpen ? 'open' : ''}`}
        onClick={() => setIsSidebarOpen(false)}
      />
      {/* Clean White Vertical Sidebar */}
      <aside
        className={`resq-sidebar ${isSidebarOpen ? 'open' : ''}`}
        style={{
          width: '260px',
          backgroundColor: '#FFFFFF',
          borderRight: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflowY: 'auto',
          zIndex: 30,
          boxShadow: '1px 0 3px rgba(0,0,0,0.02)',
        }}
      >
        {/* Brand / Logo Area */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              backgroundColor: '#2563EB',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icons.Shield />
          </div>
          <div>
            <div
              style={{
                fontSize: '15px',
                fontWeight: 700,
                color: '#0F172A',
                letterSpacing: '-0.3px',
                lineHeight: 1.2,
              }}
            >
              Disaster Management
            </div>
            <div
              style={{
                fontSize: '11px',
                color: '#64748B',
                fontWeight: 500,
                marginTop: '2px',
              }}
            >
              Faculty demonstration
            </div>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav
          style={{
            padding: '20px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            flex: 1,
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: '#94A3B8',
              padding: '6px 12px 10px',
            }}
          >
            Command Navigation
          </div>

          {/* 1. Overview */}
          <button
            onClick={() => { setActiveTab('overview'); setIsSidebarOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor:
                activeTab === 'overview' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'overview' ? '#2563EB' : '#475569',
              fontWeight: activeTab === 'overview' ? 600 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 0.15s ease',
            }}
          >
            <Icons.Overview />
            <span>Overview Summary</span>
          </button>

          {/* 2. Incidents */}
          <button
            onClick={() => { setActiveTab('incidents'); setIsSidebarOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor:
                activeTab === 'incidents' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'incidents' ? '#2563EB' : '#475569',
              fontWeight: activeTab === 'incidents' ? 600 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 0.15s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Icons.Incidents />
              <span>Incidents List</span>
            </div>
            {totalReports > 0 && (
              <span
                style={{
                  backgroundColor:
                    activeTab === 'incidents' ? '#DBEAFE' : '#F1F5F9',
                  color: activeTab === 'incidents' ? '#1D4ED8' : '#64748B',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '12px',
                }}
              >
                {totalReports}
              </span>
            )}
          </button>

          {/* 3. Live Map */}
          <button
            onClick={() => { setActiveTab('map'); setIsSidebarOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor:
                activeTab === 'map' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'map' ? '#2563EB' : '#475569',
              fontWeight: activeTab === 'map' ? 600 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 0.15s ease',
            }}
          >
            <Icons.Map />
            <span>Interactive Live Map</span>
          </button>

          {/* 4. Rescue Teams */}
          <button
            onClick={() => { setActiveTab('teams'); setIsSidebarOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor:
                activeTab === 'teams' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'teams' ? '#2563EB' : '#475569',
              fontWeight: activeTab === 'teams' ? 600 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 0.15s ease',
            }}
          >
            <Icons.Teams />
            <span>Rescue Coordination</span>
          </button>

          {/* 5. Weather & Roads */}
          <button
            onClick={() => { setActiveTab('weather_roads'); setIsSidebarOpen(false); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor:
                activeTab === 'weather_roads' ? '#EFF6FF' : 'transparent',
              color: activeTab === 'weather_roads' ? '#2563EB' : '#475569',
              fontWeight: activeTab === 'weather_roads' ? 600 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 0.15s ease',
            }}
          >
            <Icons.Weather />
            <span>Weather & Road Status</span>
          </button>
          {[...(currentUserRole === 'ADMIN' ? [['ground_reports', 'Ground reports'] as const, ['disaster_alerts', 'Disaster alerts'] as const, ['community', 'Assistance & rewards'] as const, ['relief', 'Relief & recovery'] as const, ['accounts', 'Account directory'] as const] : []),
            ['predictions', 'Risk predictions'] as const].map(([tab, label]) =>
            <button key={tab} onClick={() => { setActiveTab(tab); setIsSidebarOpen(false); }}
              style={{ textAlign: 'left', border: 0, padding: '10px 14px', borderRadius: 8, cursor: 'pointer',
                background: activeTab === tab ? '#EFF6FF' : 'transparent', color: '#1E3A5F', fontWeight: 600 }}>
              {label}
            </button>)}
        </nav>

        {/* Bottom Doctrine & Compliance Card */}
        <div
          style={{
            margin: '16px',
            padding: '14px',
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: '#0F172A',
              marginBottom: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: '#D97706',
              }}
            />
            Operational Policy
          </div>
          <div
            style={{
              fontSize: '11px',
              color: '#64748B',
              lineHeight: 1.45,
            }}
          >
            Unverified reports must never be treated as verified incidents. Status
            updates require authorized verification.
          </div>
          <div
            style={{
              marginTop: '8px',
              paddingTop: '8px',
              borderTop: '1px solid #E2E8F0',
              fontSize: '10px',
              color: '#94A3B8',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>Telemetry Synced:</span>
            <span style={{ fontWeight: 600, color: '#475569' }}>
              {lastRefreshedAt || 'Just now'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Column: Header + Scrollable Content */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
        }}
      >
        {/* Modern Top Navigation Bar */}
        <header
          style={{
            height: '64px',
            backgroundColor: '#FFFFFF',
            borderBottom: '1px solid #E2E8F0',
            padding: '0 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          {/* Breadcrumb & Context */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="resq-mobile-menu-btn"
              aria-label="Toggle navigation menu"
              onClick={() => setIsSidebarOpen((open) => !open)}
              style={{
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                color: '#0F172A',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Menu
            </button>
            <span style={{ fontSize: '13px', color: '#64748B' }}>
              Command Center
            </span>
            <span style={{ color: '#CBD5E1' }}>/</span>
            <span
              style={{
                fontSize: '14px',
                fontWeight: 600,
                color: '#0F172A',
                textTransform: 'capitalize',
              }}
            >
              {activeTab === 'weather_roads'
                ? 'Weather & Road Hazards'
                : activeTab}
            </span>

          </div>

          {/* Right Controls: Telemetry, Role, Refresh */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {/* Backend Connection Status Badge */}
            <div
              title={`Status breakdown: Incidents: ${liveStatus.incidents ? 'Available' : 'Unavailable'}, Weather: ${liveStatus.weather ? 'Available' : 'Unavailable'}, Roads: ${liveStatus.roads ? 'Available' : 'Unavailable'}, Teams: ${liveStatus.teams ? 'Available' : 'Unavailable'}, Assignments: ${liveStatus.assignments ? 'Available' : 'Unavailable'}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '12px',
                fontWeight: 600,
                padding: '5px 12px',
                borderRadius: '20px',
                backgroundColor: isAllLive
                  ? '#F0FDF4'
                  : isNoneLive
                  ? '#FEF2F2'
                  : '#FFFBEB',
                color: isAllLive
                  ? '#166534'
                  : isNoneLive
                  ? '#991B1B'
                  : '#92400E',
                border: `1px solid ${
                  isAllLive ? '#BBF7D0' : isNoneLive ? '#FECACA' : '#FDE68A'
                }`,
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  backgroundColor: isAllLive
                    ? '#059669'
                    : isNoneLive
                    ? '#DC2626'
                    : '#D97706',
                }}
              />
              {isAllLive
                ? 'All data sources available'
                : isNoneLive
                ? 'Backend unavailable'
                : `Sources available (${liveCount}/5)`}
              {streamState === 'connected' ? ' · Live SSE' : streamState === 'reconnecting' ? ' · Reconnecting' : ''}
            </div>

            <span style={{ fontSize: 13, fontWeight: 700 }}>{session.user.displayName ?? currentUserRole} · {currentUserRole}</span>
            <button type="button" onClick={async () => {
              const error = await signOut();
              if (error) { setErrorMessage(error); return; }
              setSelectedIncident(null);
              setIncidents([]);
              setRescueAssignments([]);
              setRescueTeams([]);
              setSession(null);
            }}>Sign out</button>

            {/* Refresh Action Button */}
            <button
              onClick={loadDashboardData}
              disabled={isLoading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                padding: '7px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: isLoading ? 'default' : 'pointer',
                boxShadow: '0 1px 2px rgba(37, 99, 235, 0.2)',
                transition: 'background-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#1D4ED8';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#2563EB';
              }}
            >
              <Icons.Refresh />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Page Content View Area */}
        <main style={{ flex: 1, padding: '28px', overflowY: 'auto' }}>
          {errorMessage && (
            <div
              style={{
                backgroundColor: '#FEF2F2',
                color: '#991B1B',
                padding: '14px 18px',
                borderRadius: '8px',
                border: '1px solid #FECACA',
                marginBottom: '24px',
                fontSize: '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <span style={{ fontWeight: 700 }}>Notice:</span>
              <div>{errorMessage}</div>
            </div>
          )}

          {activeTab === 'overview' && <CommunicationInbox key={session.user.id} showSummary={currentUserRole === 'ADMIN'} client={async <T,>(path:string,init?:RequestInit)=>{
            const result=await request<T>('/v1'+path,init);
            if(result.error) throw new Error(result.error);
            return result.data;
          }} />}
          {activeTab === 'ground_reports' && currentUserRole === 'ADMIN' && <GroundReportDesk />}
          {activeTab === 'disaster_alerts' && currentUserRole === 'ADMIN' && <DisasterAlertDesk />}
          {activeTab === 'community' && currentUserRole === 'ADMIN' && <CommunityDesk />}
          {activeTab === 'relief' && currentUserRole === 'ADMIN' && <ReliefExercises admin client={async <T,>(path: string, init?: RequestInit) => {
            const result = await request<T>('/v1' + path, init);
            if (result.error) throw new Error(result.error);
            return result.data;
          }} />}
          {activeTab === 'predictions' && <><FacultyModels />{currentUserRole === 'ADMIN' && <><IntelligenceExercises /><MissingPersonExercises teams={rescueTeams} client={async <T,>(path: string, options?: RequestInit) => {
            const result = await request<T>('/v1' + path, options);
            if (result.error) throw new Error(result.error);
            return result.data;
          }} /></>}</>}
          {activeTab === 'accounts' && currentUserRole === 'ADMIN' && <AccountDirectory />}
          {activeTab === 'teams' && currentUserRole === 'ADMIN' && <CreateTeam onCreated={loadDashboardData} />}
          {/* TAB 1: OVERVIEW PAGE */}
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* SECTION 1: Welcome & Operational Summary Banner */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  padding: '24px 28px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  flexWrap: 'wrap',
                  gap: '16px',
                }}
              >
                <div>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: '20px',
                      fontWeight: 700,
                      color: '#0F172A',
                      letterSpacing: '-0.3px',
                    }}
                  >
                    Operational Situation Overview (Priority 1)
                  </h1>
                  <p
                    style={{
                      margin: '6px 0 0',
                      fontSize: '13px',
                      color: '#64748B',
                      maxWidth: '620px',
                      lineHeight: 1.5,
                    }}
                  >
                    Centralized command monitoring, emergency triage verification,
                    and inter-agency rescue coordination across active regional sectors.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <div
                    style={{
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>
                      SYSTEM TIME
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
                      {lastRefreshedAt || 'Live Sync'}
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>
                      DISPATCH STATUS
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#059669', marginTop: '2px' }}>
                      Operational
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: Compact, Visually Balanced KPI Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '16px',
                }}
              >
                {/* 1. TOTAL REPORTS */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '18px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      TOTAL REPORTS
                    </span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#2563EB' }} />
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#0F172A', marginTop: '8px', letterSpacing: '-0.5px' }}>
                    {totalReports}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    Citizen mobile reports
                  </div>
                </div>

                {/* 2. AWAITING REVIEW */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '18px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#D97706', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      AWAITING REVIEW
                    </span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#D97706' }} />
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#D97706', marginTop: '8px', letterSpacing: '-0.5px' }}>
                    {awaitingReview}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    Unverified citizen reports
                  </div>
                </div>

                {/* 3. VERIFIED ACTIVE */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '18px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      VERIFIED ACTIVE
                    </span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#059669' }} />
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#059669', marginTop: '8px', letterSpacing: '-0.5px' }}>
                    {verifiedActive}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    Confirmed by authorities
                  </div>
                </div>

                {/* 4. CRITICAL / HIGH SEVERITY */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '18px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      CRITICAL / HIGH SEVERITY
                    </span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#DC2626' }} />
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#DC2626', marginTop: '8px', letterSpacing: '-0.5px' }}>
                    {criticalHighCount}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    Urgent action required
                  </div>
                </div>

                {/* 5. RESCUE TEAMS DEPLOYED */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '18px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#6366F1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      RESCUE TEAMS DEPLOYED
                    </span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#6366F1' }} />
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#4F46E5', marginTop: '8px', letterSpacing: '-0.5px' }}>
                    {activeTeamsCount}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    Teams with active assignments
                  </div>
                </div>

                {/* 6. WEATHER WARNINGS */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '18px 20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      WEATHER WARNINGS
                    </span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#0D9488' }} />
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: '#0D9488', marginTop: '8px', letterSpacing: '-0.5px' }}>
                    {weatherFeedNotice ? '—' : activeAlertsCount}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                    {weatherFeedNotice ?? 'Active external entries'}
                  </div>
                </div>
              </div>

              {/* SECTION 2B: Live Severity & Incident Type Breakdown */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  padding: '18px 20px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '20px',
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Severity Distribution
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'] as const).map((sev) => {
                      const count = incidents.filter((i) => i.severity === sev).length;
                      const pct = incidents.length > 0 ? Math.round((count / incidents.length) * 100) : 0;
                      const barColor =
                        sev === 'CRITICAL' ? '#E53935' : sev === 'HIGH' ? '#EA580C' : sev === 'MEDIUM' ? '#D97706' : sev === 'LOW' ? '#2563EB' : '#64748B';
                      return (
                        <div key={sev} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
                          <span style={{ width: '72px', fontWeight: 600, color: '#334155' }}>{sev}</span>
                          <div style={{ flex: 1, height: '8px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', backgroundColor: barColor }} />
                          </div>
                          <span style={{ width: '48px', textAlign: 'right', color: '#475569', fontFamily: 'monospace' }}>{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Incident Category Breakdown
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(['FLOOD', 'FIRE', 'EARTHQUAKE', 'LANDSLIDE', 'ROAD_BLOCKAGE', 'MEDICAL', 'OTHER'] as const).map((kind) => {
                      const count = incidents.filter((i) => i.incidentType === kind).length;
                      const pct = incidents.length > 0 ? Math.round((count / incidents.length) * 100) : 0;
                      return (
                        <div key={kind} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
                          <span style={{ width: '110px', fontWeight: 600, color: '#334155' }}>{kind}</span>
                          <div style={{ flex: 1, height: '8px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#2563EB' }} />
                          </div>
                          <span style={{ width: '48px', textAlign: 'right', color: '#475569', fontFamily: 'monospace' }}>{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* SECTION 3: Two-Column Operational Layout */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
                  gap: '24px',
                }}
              >
                {/* Left Column: Recent Emergency Reports Table */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '16px',
                      paddingBottom: '12px',
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <h3
                        style={{
                          margin: 0,
                          fontSize: '15px',
                          fontWeight: 700,
                          color: '#0F172A',
                        }}
                      >
                        Recent Incoming Emergency Reports
                      </h3>
                      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                        Latest reports from citizen clients
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab('incidents')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#2563EB',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      View All ➔
                    </button>
                  </div>

                  {incidents.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#64748B', padding: '24px 0', textAlign: 'center' }}>
                      No incidents reported yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {incidents.slice(0, 4).map((inc) => (
                        <div
                          key={inc.id}
                          onClick={() => setSelectedIncident(inc)}
                          style={{
                            padding: '12px 14px',
                            borderRadius: '8px',
                            border: '1px solid #F1F5F9',
                            backgroundColor: '#F8FAFC',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = '#CBD5E1';
                            e.currentTarget.style.backgroundColor = '#FFFFFF';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = '#F1F5F9';
                            e.currentTarget.style.backgroundColor = '#F8FAFC';
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                                {inc.incidentType}
                              </span>
                              <SeverityBadge severity={inc.severity} />
                              <VerificationBadge status={inc.verificationStatus} />
                            </div>
                            <span style={{ fontSize: '11px', color: '#64748B' }}>
                              {new Date(inc.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: '12px',
                              color: '#475569',
                              marginTop: '6px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {inc.description}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Active Weather Warnings */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    padding: '20px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '16px',
                      paddingBottom: '12px',
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <h3
                        style={{
                          margin: 0,
                          fontSize: '15px',
                          fontWeight: 700,
                          color: '#0F172A',
                        }}
                      >
                        External weather warnings
                      </h3>
                      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                        Source-attributed weather alerts
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab('weather_roads')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#2563EB',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      View All ➔
                    </button>
                  </div>

                  {weatherAlerts.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#64748B', padding: '24px 0', textAlign: 'center' }}>
                      {weatherFeedNotice ?? 'The weather feed returned no alerts.'}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {weatherAlerts.slice(0, 3).map((alert) => (
                        <div
                          key={alert.id}
                          style={{
                            padding: '12px 14px',
                            borderRadius: '8px',
                            border: '1px solid #FEE2E2',
                            backgroundColor: '#FEF2F2',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#991B1B' }}>
                              {alert.headline || `${alert.alertType} Alert`}
                            </span>
                            <span
                              style={{
                                fontSize: '10px',
                                background: '#DC2626',
                                color: 'white',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                fontWeight: 700,
                              }}
                            >
                              {alert.severity}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#7F1D1D', marginTop: '4px' }}>
                            {alert.description || alert.areaDescription}
                          </div>
                          <div style={{ fontSize: '11px', color: '#B91C1C', marginTop: '6px' }}>
                            Source: {alert.source} • Valid until {new Date(alert.expiresAt).toLocaleTimeString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 4: Integrated Live Incident Map & Fleet Status */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  padding: '20px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '16px',
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>
                      Geospatial Situational Overview
                    </h3>
                    <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                      Live incident locations and recorded road hazard closures
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('map')}
                    style={{
                      background: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      color: '#1D4ED8',
                      fontSize: '12px',
                      padding: '5px 12px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    Open Fullscreen Map ➔
                  </button>
                </div>

                <DynamicMap
                  incidents={incidents}
                  roadClosures={roadClosures}
                  rescueTeams={liveTeams}
                  citizens={liveCitizens}
                  onSelectIncident={(inc) => setSelectedIncident(inc)}
                />
              </div>
            </div>
          )}

          {/* TAB 2: INCIDENTS PAGE */}
          {activeTab === 'incidents' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Header and Telemetry */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <h2
                    style={{
                      fontSize: '20px',
                      fontWeight: 700,
                      margin: 0,
                      color: '#0F172A',
                      letterSpacing: '-0.3px',
                    }}
                  >
                    Incident Operations & Verification (Priority 2)
                  </h2>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '3px 10px',
                      borderRadius: '12px',
                      background: liveStatus.incidents ? '#DCFCE7' : '#FEF3C7',
                      color: liveStatus.incidents ? '#166534' : '#92400E',
                      fontWeight: 700,
                      border: `1px solid ${liveStatus.incidents ? '#BBF7D0' : '#FDE68A'}`,
                    }}
                  >
                    {liveStatus.incidents ? '● Live Incidents API' : '⚠️ Incident data unavailable'}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#64748B' }}>
                  Showing <strong style={{ color: '#0F172A' }}>{filteredIncidents.length}</strong> of {incidents.length} incident reports
                </div>
              </div>

              {/* Search and Filters Toolbar */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  padding: '16px 20px',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                }}
              >
                <div style={{ position: 'relative', flex: '1 1 240px' }}>
                  <input
                    type="text"
                    placeholder="Search by ID, keyword, or type..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '9px 14px',
                      borderRadius: '6px',
                      border: '1px solid #CBD5E1',
                      fontSize: '13px',
                      outline: 'none',
                      backgroundColor: '#FFFFFF',
                      color: '#0F172A',
                    }}
                  />
                </div>

                <select
                  value={filterType}
                  onChange={(e) => {
                    setFilterType(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    fontSize: '13px',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  <option value="ALL">All Types</option>
                  <option value="FLOOD">FLOOD</option>
                  <option value="FIRE">FIRE</option>
                  <option value="EARTHQUAKE">EARTHQUAKE</option>
                  <option value="LANDSLIDE">LANDSLIDE</option>
                  <option value="ROAD_BLOCKAGE">ROAD BLOCKAGE</option>
                  <option value="MEDICAL">MEDICAL</option>
                  <option value="OTHER">OTHER</option>
                </select>

                <select
                  aria-label="Sort incidents"
                  value={`${sortBy}:${sortDir}`}
                  onChange={(e) => {
                    const [by, dir] = e.target.value.split(':') as ['createdAt' | 'severity' | 'status', 'asc' | 'desc'];
                    setSortBy(by);
                    setSortDir(dir);
                    setCurrentPage(1);
                  }}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    fontSize: '13px',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    cursor: 'pointer',
                    outline: 'none',
                  }}
                >
                  <option value="createdAt:desc">Newest First</option>
                  <option value="createdAt:asc">Oldest First</option>
                  <option value="severity:desc">Highest Severity</option>
                  <option value="status:asc">Status (A-Z)</option>
                </select>

                <select
                  value={filterSeverity}
                  onChange={(e) => setFilterSeverity(e.target.value)}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    fontSize: '13px',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    cursor: 'pointer',
                    outline: 'none',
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
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    fontSize: '13px',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    cursor: 'pointer',
                    outline: 'none',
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

                {(filterType !== 'ALL' ||
                  filterSeverity !== 'ALL' ||
                  filterStatus !== 'ALL' ||
                  searchQuery) && (
                  <button
                    onClick={() => {
                      setFilterType('ALL');
                      setFilterSeverity('ALL');
                      setFilterStatus('ALL');
                      setSearchQuery('');
                    }}
                    style={{
                      background: '#F1F5F9',
                      border: '1px solid #CBD5E1',
                      padding: '9px 14px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      color: '#475569',
                      fontWeight: 600,
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              {/* Incidents Table */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  overflow: 'hidden',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                }}
              >
                {filteredIncidents.length === 0 ? (
                  <div style={{ padding: '48px', textAlign: 'center', color: '#64748B', fontSize: '14px' }}>
                    No incident reports match your selected criteria.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        textAlign: 'left',
                        fontSize: '13px',
                      }}
                    >
                      <thead>
                        <tr
                          style={{
                            backgroundColor: '#F8FAFC',
                            borderBottom: '1px solid #E2E8F0',
                            color: '#64748B',
                            fontSize: '11px',
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                          }}
                        >
                          <th style={{ padding: '12px 16px' }}>ID / Type</th>
                          <th style={{ padding: '12px 16px' }}>Severity</th>
                          <th style={{ padding: '12px 16px' }}>Description</th>
                          <th style={{ padding: '12px 16px' }}>Coordinates</th>
                          <th style={{ padding: '12px 16px' }}>Status</th>
                          <th style={{ padding: '12px 16px' }}>Verification</th>
                          <th style={{ padding: '12px 16px' }}>Freshness</th>
                          <th style={{ padding: '12px 16px' }}>Reported</th>
                          <th style={{ padding: '12px 16px', textAlign: 'right' }}>
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedIncidents.map((inc) => (
                          <tr
                            key={inc.id}
                            style={{
                              borderBottom: '1px solid #F1F5F9',
                              cursor: 'pointer',
                              transition: 'background-color 0.15s ease',
                            }}
                            onClick={() => setSelectedIncident(inc)}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#F8FAFC';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'transparent';
                            }}
                          >
                            <td style={{ padding: '14px 16px', fontWeight: 600 }}>
                              <div style={{ color: '#0F172A', fontSize: '13px' }}>
                                {inc.incidentType}
                              </div>
                              <div
                                style={{
                                  fontSize: '11px',
                                  color: '#94A3B8',
                                  fontFamily: 'monospace',
                                  marginTop: '2px',
                                }}
                              >
                                {inc.id.substring(0, 16)}...
                              </div>
                            </td>
                            <td style={{ padding: '14px 16px' }}>
                              <SeverityBadge severity={inc.severity} />
                            </td>
                            <td
                              style={{
                                padding: '14px 16px',
                                maxWidth: '240px',
                                color: '#334155',
                              }}
                            >
                              <div
                                style={{
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {inc.description}
                              </div>
                            </td>
                            <td
                              style={{
                                padding: '14px 16px',
                                fontFamily: 'monospace',
                                fontSize: '11px',
                                color: '#475569',
                              }}
                            >
                              {inc.latitude != null && inc.longitude != null ? (
                                `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`
                              ) : (
                                <span style={{ color: '#DC2626' }}>None</span>
                              )}
                            </td>
                            <td style={{ padding: '14px 16px' }}>
                              <StatusBadge status={inc.status} />
                            </td>
                            <td style={{ padding: '14px 16px' }}>
                              <VerificationBadge status={inc.verificationStatus} />
                            </td>
                            <td style={{ padding: '14px 16px' }}>
                              <FreshnessBadge freshness={inc.freshness} />
                            </td>
                            <td
                              style={{
                                padding: '14px 16px',
                                color: '#64748B',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {new Date(inc.createdAt).toLocaleString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedIncident(inc);
                                }}
                                style={{
                                  backgroundColor: '#EFF6FF',
                                  color: '#1D4ED8',
                                  border: '1px solid #BFDBFE',
                                  padding: '5px 12px',
                                  borderRadius: '6px',
                                  fontSize: '12px',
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
                  </div>
                )}
                {filteredIncidents.length > pageSize && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 16px',
                      borderTop: '1px solid #E2E8F0',
                      backgroundColor: '#F8FAFC',
                      fontSize: '12px',
                      color: '#475569',
                    }}
                  >
                    <span>
                      Page {safePage} of {totalPages} ({filteredIncidents.length} incidents)
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          background: '#FFFFFF',
                          cursor: safePage <= 1 ? 'default' : 'pointer',
                        }}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          background: '#FFFFFF',
                          cursor: safePage >= totalPages ? 'default' : 'pointer',
                        }}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LIVE MAP PAGE */}
          {activeTab === 'map' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <h2
                    style={{
                      fontSize: '20px',
                      fontWeight: 700,
                      margin: 0,
                      color: '#0F172A',
                      letterSpacing: '-0.3px',
                    }}
                  >
                    Interactive Incident & Hazard Map (Priority 3)
                  </h2>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '3px 10px',
                      borderRadius: '12px',
                      background: liveStatus.incidents ? '#DCFCE7' : '#FEF3C7',
                      color: liveStatus.incidents ? '#166534' : '#92400E',
                      border: `1px solid ${liveStatus.incidents ? '#BBF7D0' : '#FDE68A'}`,
                      fontWeight: 700,
                    }}
                  >
                    {liveStatus.incidents
                      ? streamState === 'connected'
                        ? 'Live SSE Spatial Stream'
                        : 'Live Spatial Layers'
                      : 'Spatial Feed Unavailable'}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#64748B' }}>
                  Mapping incidents, rescue team GPS ({liveTeams.filter((t) => t.latitude != null).length}), citizen live locations ({liveCitizens.length}) & road closures
                </div>
              </div>

              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  padding: '16px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                }}
              >
                <DynamicMap
                  incidents={incidents}
                  roadClosures={roadClosures}
                  rescueTeams={liveTeams}
                  citizens={liveCitizens}
                  onSelectIncident={(inc) => setSelectedIncident(inc)}
                />
              </div>
            </div>
          )}

          {/* TAB 4: RESCUE TEAMS PAGE */}
          {activeTab === 'teams' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <h2
                    style={{
                      fontSize: '20px',
                      fontWeight: 700,
                      margin: 0,
                      color: '#0F172A',
                      letterSpacing: '-0.3px',
                    }}
                  >
                    Rescue Team Coordination (Priority 4)
                  </h2>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '3px 10px',
                      borderRadius: '12px',
                      background:
                        liveStatus.teams && liveStatus.assignments
                          ? '#DCFCE7'
                          : '#FEF3C7',
                      color:
                        liveStatus.teams && liveStatus.assignments
                          ? '#166534'
                          : '#92400E',
                      border: `1px solid ${
                        liveStatus.teams && liveStatus.assignments
                          ? '#BBF7D0'
                          : '#FDE68A'
                      }`,
                      fontWeight: 700,
                    }}
                  >
                    {liveStatus.teams && liveStatus.assignments
                      ? '● Team and assignment data available'
                      : '⚠️ Team or assignment data unavailable'}
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
                  gap: '24px',
                }}
              >
                {/* Registered Rescue Units */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '20px',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <h3
                    style={{
                      margin: '0 0 16px 0',
                      fontSize: '15px',
                      fontWeight: 700,
                      color: '#0F172A',
                    }}
                  >
                    Registered Rescue Units ({rescueTeams.length})
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {rescueTeams.map((team) => (
                      <div
                        key={team.id}
                        style={{
                          padding: '14px 16px',
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          backgroundColor: '#F8FAFC',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px', color: '#0F172A' }}>
                            {team.name}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '3px' }}>
                            Type: {team.teamType} • Base: {team.baseLocation || 'Central Depot'}
                          </div>
                          {team.contactInfo && (
                            <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                              Contact: {team.contactInfo}
                            </div>
                          )}
                          {team.latitude != null && team.longitude != null && (
                            <div style={{ fontSize: '11px', color: '#065F46', fontFamily: 'monospace', marginTop: '3px' }}>
                              Live GPS: {team.latitude.toFixed(4)}, {team.longitude.toFixed(4)}
                              {team.locationUpdatedAt ? ` (${new Date(team.locationUpdatedAt).toLocaleTimeString()})` : ''}
                            </div>
                          )}
                        </div>
                        <span
                          style={{
                            padding: '3px 10px',
                            borderRadius: '12px',
                            fontSize: '11px',
                            fontWeight: 700,
                            backgroundColor:
                              team.status === 'AVAILABLE' ? '#DCFCE7' : '#FEF3C7',
                            color:
                              team.status === 'AVAILABLE' ? '#166534' : '#92400E',
                            border: `1px solid ${
                              team.status === 'AVAILABLE' ? '#BBF7D0' : '#FDE68A'
                            }`,
                          }}
                        >
                          {team.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Active Field Assignments */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '20px',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <h3
                    style={{
                      margin: '0 0 16px 0',
                      fontSize: '15px',
                      fontWeight: 700,
                      color: '#0F172A',
                    }}
                  >
                    Active Field Assignments ({rescueAssignments.length})
                  </h3>
                  {rescueAssignments.length === 0 ? (
                    <div style={{ color: '#64748B', fontSize: '13px', padding: '24px 0', textAlign: 'center' }}>
                      No active team assignments. Open a verified incident to assign a team.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {rescueAssignments.map((assign) => (
                        <div
                          key={assign.id}
                          style={{
                            padding: '14px 16px',
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                            backgroundColor: '#F8FAFC',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 700, fontSize: '13px', color: '#0F172A' }}>
                              {assign.team?.name || rescueTeams.find((t) => t.id === assign.teamId)?.name || assign.teamId}
                            </span>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                                backgroundColor: '#EFF6FF',
                                color: '#1D4ED8',
                                border: '1px solid #BFDBFE',
                              }}
                            >
                              {assign.status}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: '#475569', marginTop: '6px' }}>
                            Incident: {assign.incident ? `${assign.incident.incidentType} (${assign.incident.severity})` : assign.incidentId}
                          </div>
                          {assign.notes && (
                            <div style={{ fontSize: '12px', color: '#334155', marginTop: '4px', fontStyle: 'italic' }}>
                              Notes: {assign.notes}
                            </div>
                          )}
                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '6px' }}>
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

          {/* TAB 5: WEATHER & ROAD STATUS PAGE */}
          {activeTab === 'weather_roads' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <h2
                    style={{
                      fontSize: '20px',
                      fontWeight: 700,
                      margin: 0,
                      color: '#0F172A',
                      letterSpacing: '-0.3px',
                    }}
                  >
                    Weather Warnings & Road Hazards (Priority 5)
                  </h2>
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '3px 10px',
                      borderRadius: '12px',
                      background:
                        liveStatus.weather && liveStatus.roads
                          ? '#DCFCE7'
                          : '#FEF3C7',
                      color:
                        liveStatus.weather && liveStatus.roads
                          ? '#166534'
                          : '#92400E',
                      border: `1px solid ${
                        liveStatus.weather && liveStatus.roads
                          ? '#BBF7D0'
                          : '#FDE68A'
                      }`,
                      fontWeight: 700,
                    }}
                  >
                    {liveStatus.weather && liveStatus.roads
                      ? '● Alert and road data available'
                      : '⚠️ Alert or road data is limited'}
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
                  gap: '24px',
                }}
              >
                {/* Weather Alerts List */}
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '20px',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <h3
                    style={{
                      margin: '0 0 16px 0',
                      fontSize: '15px',
                      fontWeight: 700,
                      color: '#0F172A',
                    }}
                  >
                    External Weather Alerts ({weatherAlerts.length})
                  </h3>
                  {weatherFeedNotice && <p role="status">{weatherFeedNotice}</p>}
                  {weatherAlerts.map((w) => (
                    <div
                      key={w.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '8px',
                        border: '1px solid #FEE2E2',
                        backgroundColor: '#FEF2F2',
                        marginBottom: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '13px', color: '#991B1B' }}>
                          {w.headline || `${w.alertType} Warning`}
                        </span>
                        <span
                          style={{
                            background: '#DC2626',
                            color: 'white',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '10px',
                            fontWeight: 700,
                          }}
                        >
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
                <div
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '20px',
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <h3
                    style={{
                      margin: '0 0 16px 0',
                      fontSize: '15px',
                      fontWeight: 700,
                      color: '#0F172A',
                    }}
                  >
                    Active Road Blockages & Closures ({roadClosures.length})
                  </h3>
                  {roadClosures.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '8px',
                        border: '1px solid #FED7AA',
                        backgroundColor: '#FFF7ED',
                        marginBottom: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '13px', color: '#9A3412' }}>
                          ⛔ {r.locationDescription}
                        </span>
                        <span
                          style={{
                            background: '#EA580C',
                            color: 'white',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '10px',
                            fontWeight: 700,
                          }}
                        >
                          {r.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#7C2D12', marginTop: '4px', fontFamily: 'monospace' }}>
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
      {selectedIncident && !detail?.incident && (
        <div role="status">
          {detail ? 'Incident details unavailable.' : 'Loading incident details…'}
          <button onClick={() => setSelectedIncident(null)}>Close</button>
        </div>
      )}
      {detail?.incident && (
        <IncidentDetailModal
          incident={detail.incident}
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
