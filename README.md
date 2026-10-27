# Disaster Management System

A student-built disaster-response support prototype for reporting emergencies, saving reports offline, exchanging limited messages between compatible nearby devices, and helping authorized responders coordinate.

> This prototype is not a replacement for official emergency services. Do not rely on unfinished features during a real emergency.

## Goals
- Citizen reports with incident type, severity, description, timestamp, and location.
- Offline local storage and later synchronization.
- Bluetooth messaging where supported and tested on real devices.
- Authorized government/rescue dashboard.
- Road-closure-aware routing, weather alerts, and assistance coordination.
- RL routing experiments compared with an A* baseline.

## Stack
- Mobile: Flutter/Dart; local storage: SQLite
- Backend: Node.js/Express
- Database: MySQL/Prisma
- Dashboard: Next.js
- Routing/RL: Python, NetworkX, A*, then controlled RL experiments
- Map: Leaflet with an approved map-data provider
- Bluetooth: mobile-compatible implementation validated on target devices

## Structure
```text
disaster-management/
├── README.md
├── docs/
├── mobile-app/
├── backend/
├── communication/
├── routing/
├── reinforcement-learning/
├── dashboard/
└── integration-tests/
```

## Team Ownership
| Member | Responsibility |
|---|---|
| 1 | Flutter citizen app |
| 2 | Backend, database, weather |
| 3 | Bluetooth/offline communication |
| 4 | Routing, rescue coordination, RL |
| 5 | Dashboard, integration testing |

## Start Here
Read `docs/ARCHITECTURE.md`, `docs/API.md`, and `docs/STATUS_LIFECYCLE.md` first. Read the module-specific docs before implementing offline sync, Bluetooth, routing, database, or security features.

## Development Rules
- Work in your assigned feature branch; do not push directly to `main`.
- Open a pull request and wait for review.
- Follow shared API/status contracts.
- Do not commit secrets, production configuration, or real personal data.
- Label mock data clearly.
- Add tests and update docs when shared behaviour changes.
- Prioritize a working end-to-end report workflow before advanced features.

## Safety and Privacy
A received report is not necessarily verified; Bluetooth receipt is not server receipt; a route is not a safety guarantee; an assistance offer is not a confirmed rescue. Show timestamps and stale/offline states, protect precise location, and disclose incomplete or mocked features.
