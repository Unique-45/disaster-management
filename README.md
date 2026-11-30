# Disaster Management System

A student-built Disaster Management System intended to bring together a citizen mobile application, emergency/SOS reporting, backend and database, authorized response dashboard, Bluetooth/offline communication, disaster alerts, routing, rescue coordination, and reinforcement-learning (RL) experiments. The full planned scope is retained even where implementation or design evidence is not yet present in this checkout.

> This prototype is not a replacement for official emergency services. Do not rely on unfinished features during a real emergency.

## System scope and status

The final system is intended to include all planned modules: the citizen mobile application (including SOS/emergency reporting), backend services and database, authorized admin/rescue dashboard, Bluetooth and offline communication/synchronization, disaster alerts and communications, intelligent routing, rescue/assistance coordination, RL evaluation, and required external integrations. A feature is not out of scope merely because its documentation is incomplete or missing.

Status labels used throughout the central documentation:

- **Implemented:** evidence in this checkout shows the feature exists in code. This label requires source inspection; a guide or README alone is not evidence.
- **Designed:** a documented design, contract, or specification exists, but implementation has not been established.
- **Planned:** an intended final-system capability or requirement without enough detail/evidence to call it designed or implemented.
- **Pending confirmation:** a decision, interface, provider, policy, or operational detail needs approval from the responsible project owner.

The module READMEs in this checkout are implementation guides/specifications, not proof that their described systems are built. Current central status and coverage are tracked in [`docs/DOCUMENTATION_INVENTORY.md`](docs/DOCUMENTATION_INVENTORY.md), with scope in [`docs/project-overview/PROJECT_SCOPE.md`](docs/project-overview/PROJECT_SCOPE.md) and requirements in [`docs/project-overview/SRS.md`](docs/project-overview/SRS.md).

## Intended capabilities

- Citizen mobile application for SOS/emergency reports with incident details, severity, timestamp, and location.
- Offline report/message storage and synchronization when connectivity returns.
- Bluetooth exchange and store-and-forward communication between compatible devices, subject to an approved protocol and device validation.
- Disaster communications and alerts, including freshness and source information and required official/external integrations.
- Authorized admin/government/rescue dashboard for incident monitoring and response coordination.
- Road-condition-aware intelligent routing, rescue/assistance coordination, and RL experiments evaluated against a documented baseline.
- Backend APIs, persistent database, authentication/authorization, and integration among the modules.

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
Read [`docs/project-overview/PROJECT_OVERVIEW.md`](docs/project-overview/PROJECT_OVERVIEW.md), [`docs/project-overview/PROJECT_SCOPE.md`](docs/project-overview/PROJECT_SCOPE.md), and [`docs/DOCUMENTATION_INVENTORY.md`](docs/DOCUMENTATION_INVENTORY.md) first. Then consult the architecture, API, status, database, offline, Bluetooth, routing/RL, security, testing, deployment, and user-guide documents linked there. Confirm pending contracts with their owners before integrating modules.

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
