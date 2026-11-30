# Documentation Inventory — ResQ-Safe 360

## Scope and authority

Updated on 30 November 2026 after the correction pass. The original audit inspected 38 Markdown files; its report was the 39th, and DOCUMENTATION_CORRECTION_REPORT.md is the 40th. This register covers all 40. Original audit findings remain in DOCUMENTATION_AUDIT_REPORT.md; corrections and open decisions are in the correction report.

**Master SRS:** docs/project-overview/SRS.md is the single authoritative *proposed requirements* reference for documentation alignment. Its own baseline approval remains **pending project-owner decision**. It is not an implementation, test, deployment, or release certificate. Older SRS files are preserved as historical snapshots.

Statuses below describe **document maintenance**, not feature completion:

- **Current:** fit for its stated purpose and evidence scope now; may still describe unapproved proposals or dated source snapshots.
- **Needs Update:** substantive reconciliation with the master SRS or newer evidence is needed.
- **Outdated:** superseded guidance with no distinct active purpose.
- **Duplicate/Overlapping:** overlaps another document and needs an ownership decision; unique details remain preserved.
- **Incomplete:** empty or too incomplete for its stated purpose.
- **Historical:** retained for provenance, not current direction.
- **Pending Implementation Evidence:** structurally ready, but its intended result/evidence content has not been recorded.

The eight overlapping root proposals now have explicit authority notices and are Historical, with unique content preserved. Historical does not mean deletion. Source-referenced documents describe specific remote branch revisions, not an integrated checkout. Documented placeholders are Pending Implementation Evidence, not filled procedures or manuals.

## Subject ownership

| Subject | Authoritative document | Complementary or historical material |
|---|---|---|
| Proposed system requirements, requirement IDs, release gates, decisions | project-overview/SRS.md | PROJECT_SCOPE.md and PROJECT_OVERVIEW.md are summaries; four SRS copies are historical |
| Scope summary and stakeholder framing | project-overview/PROJECT_SCOPE.md | PROJECT_OVERVIEW.md is reader introduction; SRS governs requirements |
| Architecture and component boundaries | architecture/SYSTEM_ARCHITECTURE.md | COMPONENT_DIAGRAM.md, SEQUENCE_DIAGRAMS.md and SDS.md retain their distinct views; ARCHITECTURE.md is an initial proposal |
| API as inspected and target contract discrepancies | technical/API_DOCUMENTATION.md | API.md retains initial proposal examples; SRS section 18 governs proposed requirement boundaries |
| Central schema and database operations | technical/DATABASE_DOCUMENTATION.md | architecture/ER_DIAGRAM.md owns the diagram/relationship view; DATABASE_SCHEMA.md is a proposal |
| Security implementation findings | technical/SECURITY.md | SECURITY_AND_PRIVACY.md retains normative checklist; SRS controls requirements |
| Offline and Bluetooth technical design/evidence | technical/BLUETOOTH_OFFLINE.md | BLUETOOTH_PROTOCOL.md owns candidate envelope/relay detail; OFFLINE_SYNC.md owns initial sync/UX proposal |
| Routing implementation and RL research boundary | technical/ROUTING_RL.md | ROUTING_CONTRACT.md retains initial candidate request, metrics and responsibility split |
| Cross-domain state semantics | STATUS_LIFECYCLE.md | API_DOCUMENTATION.md records actual API enums; SRS section 12 governs proposed state principles |
| Test strategy | testing/TEST_PLAN.md | TESTING.md is initial checklist |
| Executable scenario specifications | testing/TEST_CASES.md | SRS section 15 is requirement-to-test traceability |
| Actual test execution record | testing/TEST_REPORT.md | No executed result is recorded in that template |
| Known critical location defect | technical/CRITICAL_DEFECTS.md | SRS section 23 sets the proposed release blocker |
| Deployment procedure | deployment/DEPLOYMENT_GUIDE.md | Decision-pending placeholder; no operational procedure exists |
| Citizen/admin instructions | user-guides/USER_MANUAL.md and ADMIN_MANUAL.md respectively | Deferred placeholders; publish only after UI and safety validation |
| Academic synthesis, limitations and future scope | academic/PROJECT_REPORT.md, LIMITATIONS.md, FUTURE_SCOPE.md respectively | Report is evidence-pending placeholder; limitations and future scope are current, qualified documents |

## Complete file register

Paths are relative to docs/. Status is document maintenance status, not feature implementation status. “Yes — dated source snapshots only” means the document cites or summarizes inspected source from separate feature branches; it never means integrated runtime, production or test evidence. The original audit remains a historical finding record, while the correction report records the current disposition. Related SRS IDs are pointers, not approval.

| File | Purpose and present content | Status | Authoritative ownership / relationship | Dependencies | Related SRS requirements | Implementation evidence available |
|---|---|---|---|---|---|---|
| API.md | Initial API payloads, response examples, retry and endpoint proposals | Historical | technical/API_DOCUMENTATION.md; preserve proposal details | SRS §§3, 12, 18; STATUS_LIFECYCLE.md | FR-API-01–03; FR-SOS-01–06 | No — proposal/history |
| ARCHITECTURE.md | Initial stack, five-member plan, flows and integration sequence | Historical | architecture/SYSTEM_ARCHITECTURE.md; historical planning detail | SRS §§10, 16, 21; SDS.md | FR-INTG-01–04; FR-ROUTE-01–08 | No — proposal/history |
| BLUETOOTH_PROTOCOL.md | Candidate message envelope, states, ACK, relay and expiry | Historical | technical/BLUETOOTH_OFFLINE.md; distinct protocol proposal | SRS §§3, 12, 20; STATUS_LIFECYCLE.md | FR-BT-01–12; FR-COM-04–05 | No — proposal/history |
| DATABASE_SCHEMA.md | Proposed entities, constraints and local storage notes | Historical | technical/DATABASE_DOCUMENTATION.md; distinct candidate entities | SRS §§10, 19; ER_DIAGRAM.md | FR-API-03; FR-LOC-01–04 | No — proposal/history |
| DOCUMENTATION_AUDIT_REPORT.md | Historical baseline audit findings from 30 November 2026 | Historical | Historical audit; correction report records disposition | SRS.md; all 38 pre-existing docs; this inventory | All SRS areas; OD-01–18 | No — proposal/history |
| DOCUMENTATION_CORRECTION_REPORT.md | Corrections, unresolved decisions, source evidence and residual risks | Current | Correction record; SRS remains requirements authority | SRS.md; original audit; this inventory | All SRS areas; OD-01–18 | Not applicable — documentation |
| DOCUMENTATION_INVENTORY.md | Complete register and ownership map | Current | This inventory | SRS.md; DOCUMENTATION_AUDIT_REPORT.md | All SRS areas | Not applicable — documentation |
| OFFLINE_SYNC.md | Local queue, retry, photo, UI state proposal | Historical | technical/BLUETOOTH_OFFLINE.md; preserve UX detail | SRS §§3, 12, 20; STATUS_LIFECYCLE.md | FR-OFF-01–12; FR-COM-06 | No — proposal/history |
| REQUIREMENTS_GAP_ANALYSIS.md | Source-based requirements coverage and critical gaps | Current | Source analysis, subordinate to SRS | SRS §§3–4, 15–16, 23; CRITICAL_DEFECTS.md | SRS §9.1 RGA map; B-01–08 | Yes — dated source snapshots only |
| ROUTING_CONTRACT.md | Initial A* request/response and evaluation proposal | Historical | technical/ROUTING_RL.md; preserve metrics | SRS §§3, 18; API_DOCUMENTATION.md | FR-ROUTE-01–08; FR-AI-RL-01–03 | No — proposal/history |
| SECURITY_AND_PRIVACY.md | Initial principles, privacy and pre-demo checklist | Historical | technical/SECURITY.md for findings; SRS for requirements | SRS §§4, 13, 22; SECURITY.md | NFR-SEC-01–07; NFR-PRIV-01–04 | No — proposal/history |
| STATUS_LIFECYCLE.md | Proposed sync, incident, verification, delivery and assistance states | Current | Cross-domain status proposal | SRS §§3, 12, 18; API_DOCUMENTATION.md | FR-SOS; FR-COM-05; NFR-SAFE-01–03 | Not applicable — documentation |
| TESTING.md | Initial test levels, scenarios and release checklist | Historical | testing/TEST_PLAN.md; preserve scenarios | SRS §15; TEST_CASES.md | SRS §15; NFR-SAFE-01–03 | No — proposal/history |
| academic/FUTURE_SCOPE.md | Planned completion areas and maturity principles | Current | Future-scope summary | SRS §§2, 16, 22; PROJECT_SCOPE.md | SRS §§2.2.1, 16; OD-01–18 | Yes — dated source snapshots only |
| academic/LIMITATIONS.md | Source-snapshot limitations and evidence boundaries | Current | Owns limitations register | SRS §23; audit report; TEST_REPORT.md | SRS §23; B-01–08 | Yes — dated source snapshots only |
| academic/PROJECT_REPORT.md | Evidence-pending academic-report placeholder | Pending Implementation Evidence | Owns future academic synthesis | SRS.md; architecture/SDS.md; TEST_REPORT.md | SRS §§15–16; NFR-AI-03 | No — pending run/implementation |
| architecture/COMPONENT_DIAGRAM.md | Source and proposed component diagrams, four AI modules | Current | Component view under SYSTEM_ARCHITECTURE.md | SRS §§10, 14; API_DOCUMENTATION.md | FR-INTG-01–04; FR-AI-RL/UDR/RP/CORE | Yes — dated source snapshots only |
| architecture/ER_DIAGRAM.md | Eight-model Prisma ERD, fields, keys, migration comparison | Current | Authoritative ER/relationship view | SRS §19; DATABASE_DOCUMENTATION.md; schema snapshot | FR-API-03; FR-LOC-01–04; SRS §19 | Yes — dated source snapshots only |
| architecture/SDS.md | Subsystem design, source paths and design decisions | Current | Detailed design under SYSTEM_ARCHITECTURE.md | SRS §§3, 10–14, 18–20; technical docs | SRS §§3–4, 10–14, 18–20 | Yes — dated source snapshots only |
| architecture/SEQUENCE_DIAGRAMS.md | Source-informed and proposed interaction sequences | Current | Authoritative sequence view | SRS §§11–12; API_DOCUMENTATION.md; BLUETOOTH_OFFLINE.md | FR-SOS; FR-OFF; FR-INTG | Yes — dated source snapshots only |
| architecture/SYSTEM_ARCHITECTURE.md | Source-evidenced and target architecture, boundaries and gaps | Current | Architecture owner | SRS §§10, 14, 16; SDS.md; technical docs | SRS §§10, 14, 16; FR-INTG | Yes — dated source snapshots only |
| deployment/DEPLOYMENT_GUIDE.md | Decision-pending deployment-procedure placeholder | Pending Implementation Evidence | Owns future deployment runbook | SRS §§13, 16, 22–23; TEST_REPORT.md | NFR-AVAIL-01–02; NFR-OBSERV-01; OD-17 | No — pending run/implementation |
| project-overview/PROJECT_OVERVIEW.md | Reader introduction, capabilities, stack and maturity | Current | Overview; SRS controls requirements | SRS §§2–4, 10, 16, 21; SYSTEM_ARCHITECTURE.md | SRS §§2–4, 16, 21 | Yes — dated source snapshots only |
| project-overview/PROJECT_SCOPE.md | Scope, actors, deliverables, phases and old ownership | Current | Scope summary; SRS controls requirements | SRS §§2–4, 16, 21–22; PROJECT_OVERVIEW.md | SRS §§2–4, 16, 21–22 | Yes — dated source snapshots only |
| project-overview/SRS.md | Proposed requirements, traceability, phase gates and decisions | Current | **Master SRS; approval pending** | Gap analysis; technical references; owner decisions | Master; all FR/NFR IDs | No — proposed requirements |
| project-overview/SRS_PRE_ENHANCEMENT_BACKUP.md | Early 167-ID SRS baseline | Historical | Superseded by SRS.md | SRS.md for comparison only | Historical 167 IDs | Not applicable — documentation |
| project-overview/SRS_PRE_FINALIZATION_BACKUP.md | 191-ID pre-finalization SRS | Historical | Superseded by SRS.md | SRS.md for comparison only | Historical 191 IDs | Not applicable — documentation |
| project-overview/SRS_RECOVERED_FROM_CODEX_HISTORY.md | Byte-identical recovered copy of early SRS | Historical | Duplicate preservation copy | SRS_PRE_ENHANCEMENT_BACKUP.md | Historical 167 IDs | Not applicable — documentation |
| project-overview/SRS_RECOVERED_FROM_GIT_OBJECT.md | Byte-identical recovered copy of early SRS | Historical | Duplicate preservation copy | SRS_PRE_ENHANCEMENT_BACKUP.md | Historical 167 IDs | Not applicable — documentation |
| technical/API_DOCUMENTATION.md | Dated source API inventory, client mismatches, candidate improvements | Current | API evidence and reconciliation owner | SRS §18; STATUS_LIFECYCLE.md; source snapshots | FR-API-01–03; FR-LOC-01–04; SRS §18 | Yes — dated source snapshots only |
| technical/BLUETOOTH_OFFLINE.md | Offline source evidence, Bluetooth mock boundary and proposed transport | Current | Offline/Bluetooth technical owner | SRS §§3, 20; BLUETOOTH_PROTOCOL.md; source snapshots | FR-OFF-01–12; FR-BT-01–12; SRS §20 | Yes — dated source snapshots only |
| technical/CRITICAL_DEFECTS.md | Location-provenance defect and acceptance criteria | Current | Defect specification | SRS §§3, 23; API_DOCUMENTATION.md; source snapshots | FR-LOC-01–04; B-01 | Yes — dated source snapshots only |
| technical/DATABASE_DOCUMENTATION.md | Prisma/MySQL source model, migrations and data-operation findings | Current | Database implementation reference | SRS §19; ER_DIAGRAM.md; schema snapshot | FR-API-03; FR-LOC-01–04; SRS §19 | Yes — dated source snapshots only |
| technical/ROUTING_RL.md | FastAPI/A* source evidence and distinct proposed RL design | Current | Routing and RL technical reference | SRS §§3, 14, 18; ROUTING_CONTRACT.md | FR-ROUTE-01–08; FR-AI-RL-01–03 | Yes — dated source snapshots only |
| technical/SECURITY.md | Source-based controls, risks and remediation proposals | Current | Security evidence and findings | SRS §§4, 13, 22; SECURITY_AND_PRIVACY.md | NFR-SEC-01–07; NFR-OBSERV-01 | Yes — dated source snapshots only |
| testing/TEST_CASES.md | 40 planned scenario specifications; no execution results | Current | Owns planned test cases | SRS §§3–4, 15; TEST_PLAN.md; contracts | SRS §§3–4, 15; B-01–08 | Yes — dated source snapshots only |
| testing/TEST_PLAN.md | Test levels, evidence rules and readiness checklist | Current | Test strategy owner | SRS §§13, 15–16; TEST_CASES.md | SRS §§13, 15–16; B-01–08 | Yes — dated source snapshots only |
| testing/TEST_REPORT.md | Empty execution template with no actual runs | Pending Implementation Evidence | Test outcome owner | TEST_PLAN.md; TEST_CASES.md; approved build/environment | SRS §15; all enabled requirements | No — pending run/implementation |
| user-guides/ADMIN_MANUAL.md | Deferred admin-guide placeholder | Pending Implementation Evidence | Owns future authority instructions | SRS §§3, 12, 22; verified dashboard UI | FR-ADM; FR-RES; NFR-SAFE | No — pending run/implementation |
| user-guides/USER_MANUAL.md | Deferred citizen-guide placeholder | Pending Implementation Evidence | Owns future citizen instructions | SRS §§3, 12, 22; verified mobile UI | FR-CIT; FR-SOS; FR-OFF; NFR-SAFE | No — pending run/implementation |

## Maintenance rule

The SRS defines proposed requirements. Technical references describe audited branch snapshots and must be refreshed against the actual integration revision before a release claim. When an owner approves a decision, update the SRS decision record first, then reconcile each dependent document and its tests. Retain historical SRS files unchanged. Root proposals retain unique examples and historical context; use the named subject owner for active guidance. Any later consolidation requires review. Record real test runs only in TEST_REPORT.md with build, environment, actual outcome and evidence.
