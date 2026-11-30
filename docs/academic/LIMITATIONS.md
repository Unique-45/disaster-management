# Project Limitations and Evidence Boundaries

**Disposition:** Completed from verified documentation and dated source snapshots on 30 November 2026. This is a limitations register, not a test report or project-owner acceptance decision. The proposed [master SRS](../project-overview/SRS.md) §23 and [audit report](../DOCUMENTATION_AUDIT_REPORT.md) govern the linked blockers; approval remains pending.

| Limitation | Evidence and consequence | Resolution evidence needed |
|---|---|---|
| No integrated release established | Current documentation checkout contains module guides; technical references inspect separate feature-branch revisions. | Named integrated build, environment, end-to-end results and owner acceptance. |
| Location integrity | Audited mobile report payload can substitute fixed coordinates when location is absent; backend requires coordinates. A map point could be misleading. | OD-03, corrected code/schema and B-01 tests covering unavailable/manual/last-known location. |
| Identity and permissions | Audited token endpoint takes a user ID without evidenced credential proof; public/optional reads and client mock fallbacks have separate risks. | OD-02, negative authorization and session tests. |
| Cross-client compatibility | Routing/assistance payloads and dashboard list filters/roles differ from inspected backend contracts. | OD-15, approved DTO/enum mapping and consumer tests. |
| Offline durability | Native JSON-file errors may be suppressed; web store is memory-only; mobile retries individually. | OD-04 and platform restart/crash/partial-sync evidence. |
| Nearby communication | Audited Bluetooth gateway is simulated, with no verified radio transfer or receipt. Local Wi-Fi/gateway are proposals. | OD-05, production transport, threat model and real-device evidence. |
| Route and alert quality | FastAPI A* uses a synthetic graph; weather provider defaults to mock. A computed route or populated alert view is not live safety evidence. | OD-07/08, provider/graph provenance, freshness and no-route tests. |
| AI, rewards and sensitive services | Four AI modules, ledger/appeals and Phase 7 services lack verified complete implementation/evaluation in the audited snapshots. | Separate OD-09–14/18 policies, implementations and evaluations. |
| Testing and operations | TEST_REPORT.md contains no executed runs; deployment guide has no approved environment procedure. | Traceable tests, backup/restore, monitoring and OD-17 release review. |

This register should be updated against a selected integration revision. A limitation is not closed by a proposal, mock, passing isolated source test, or an unreviewed checklist. No real-world emergency effectiveness is claimed.
