# Default owner decisions

**SRS revision 1.4 · 2 December 2026**
Use this register with the [SRS](SRS.md#default-owner-decisions-and-autonomous-development-policy) and the [requirements audit](SRS_AUDIT_REPORT.md). OD identifiers preserve their §22 meanings. DD identifiers refine requirements where a single OD spans several independent decisions. Audit references beginning with § identify audit sections.

Unless a dated row-specific revision says otherwise, each entry has status **DEFAULT SET** and revision history **1.3 · 1 December 2026 · initial documented development default**. This shared history applies individually until superseded by a dated row-specific change. Implementation or test status requires separate evidence. The category governs the operation described in that entry. Where decisions intersect, apply each restriction to its operation.

## Decision index

| Decision | Category | Subject |
|---|---|---|
| [OD-01](#od-01) | A | Release scope |
| [OD-02](#od-02) | B | Staff and session authority |
| [OD-03](#od-03) | B | Location provenance |
| [OD-04](#od-04) | A | Durable local queue |
| [OD-05](#od-05) | B | Encrypted relay |
| [OD-06](#od-06) | A | Quick SOS and withdrawal |
| [OD-07](#od-07) | B | Forecast, news and cascading hazards |
| [OD-08](#od-08) | B | Road graph and A* |
| [OD-09](#od-09) | A | Simulation-only RL |
| [OD-10](#od-10) | B | Model 3, SOS priority and rescue team matching |
| [OD-11](#od-11) | B | Independent contribution verification |
| [OD-12](#od-12) | B | Contribution points and recognition |
| [OD-13](#od-13) | C | Financial programs |
| [OD-14](#od-14) | C | Location retention and disclosure |
| [OD-15](#od-15) | A | API ownership and replay |
| [OD-16](#od-16) | C | Migration and ledger reconciliation |
| [OD-17](#od-17) | C | Production operations and recovery |
| [OD-18](#od-18) | B | Evaluation and model promotion |
| [OD-19](#od-19) | B | Abuse limits and audit |
| [OD-20](#od-20) | C | Incident lifecycle and assignment |
| [OD-21](#od-21) | B | Community participation |
| [OD-22](#od-22) | B | Report authenticity |
| [OD-23](#od-23) | B | Nearby SOS audience |
| [OD-24](#od-24) | B | Registration and verification |
| [DD-01](#dd-01) | A | Citizen sessions and credentials |
| [DD-02](#dd-02) | B | Citizen profile and recovery |
| [DD-03](#dd-03) | A | Ground observation intake |
| [DD-04](#dd-04) | A | Assessment jobs and extraction |
| [DD-05](#dd-05) | B | Ground evidence exchange and history |
| [DD-06](#dd-06) | B | Emergency intake and individual triage |
| [DD-07](#dd-07) | B | Area risk baseline |
| [DD-08](#dd-08) | A | Citizen inbox |
| [DD-09](#dd-09) | B | Device push and mail |
| [DD-10](#dd-10) | C | Official warning publication |
| [DD-11](#dd-11) | B | Platform alert lifecycle |
| [DD-12](#dd-12) | C | Real dispatch |
| [DD-13](#dd-13) | C | Sanction, shortfall and appeal |
| [DD-14](#dd-14) | B | Private recognition |
| [DD-15](#dd-15) | C | Missing persons and safeguarding |
| [DD-16](#dd-16) | B | Relief inventory and recovery |
| [DD-17](#dd-17) | C | Compensation authority |
| [DD-18](#dd-18) | B | Learning and conditional polls |
| [DD-19](#dd-19) | B | Analytics and central AI |
| [DD-20](#dd-20) | A | Accessibility and device support |
| [DD-21](#dd-21) | B | Monitoring, incident response and evidence retention |
| [DD-22](#dd-22) | A | Surge and evidence gates |

## Audit dispositions

| Finding | Acceptance subject | Governing decisions |
|---|---|---|
| AUD-01 | Citizen session cap and eviction | OD-02, OD-24, DD-01 |
| AUD-02 | Private citizen profile | OD-02, OD-14, DD-02 |
| AUD-03 | Ground intake, media and idempotency | OD-03, OD-15, DD-03 |
| AUD-04 | Asynchronous assessment and recovery | OD-15, OD-18, OD-22, DD-04 |
| AUD-05 | Authenticity and extraction | OD-18, OD-22, DD-04 |
| AUD-06 | Evidence exchange and findings | OD-11, OD-20, DD-05, DD-13 |
| AUD-07 | Emergency intake and triage | OD-03, OD-06, OD-10, OD-15, OD-18, OD-20, OD-23, DD-06, DD-12 |
| AUD-08 | Independent area-risk baseline | OD-07, OD-10, OD-18, DD-07 |
| AUD-09 | Private recipient inbox | OD-03, OD-14, OD-15, OD-21, OD-23, DD-05, DD-08, DD-11 |
| AUD-10 | Per-device delivery | OD-23, DD-09 |
| AUD-11 | Single contribution ledger | OD-11, OD-12, OD-16, OD-21, DD-13, DD-14 |
| AUD-12 | Sanction and appeal safeguards | OD-11, OD-12, DD-05, DD-13 |
| AUD-13 | Platform and official alert provenance | OD-07, DD-10, DD-11 |

## Decisions

### OD-01

**Release scope** · Category A · DEFAULT SET

**SRS requirements** FR-CIT-08, FR-ADM-11, NFR-DATA-03, FR-CIT-01, FR-CIT-02, FR-CIT-03, FR-CIT-05, FR-CIT-06, FR-ADM-01, FR-ADM-02, FR-ADM-03, FR-ADM-04, FR-ADM-05, FR-ADM-06, FR-SOS-05, FR-SOS-06, FR-API-04, NFR-PRIV-02

**Audit** §8 readiness

Use the academic demo checklist in §24 on synthetic accounts and a disposable database. The first connected increment is authenticated create, durable receipt, own history and scoped review with truthful outage handling. Further releases follow §16.

- **Rationale and assumptions.** These paths give a reproducible end-to-end boundary.
- **Implementation permission and activation limits.** Run isolated walkthroughs and contract tests. Public release requires OD-17.
- **Acceptance criteria.** Lose the response after commit, retry and read one incident from both authorized clients. Record build, flags and database.

### OD-02

**Staff and session authority** · Category B · DEFAULT SET

**SRS requirements** FR-CIT-01, FR-RES-01, FR-RES-08, FR-ADM-08, FR-DASH-01, FR-DASH-02, FR-DASH-03, NFR-SEC-08, FR-ADM-01, NFR-SEC-01, NFR-SEC-05, FR-RES-02

**Audit** AUD-01, AUD-02, §5 grants

Keep two dashboards with shared typed clients. Admin provisions named staff with expiring single-use invitations. Require MFA for privileged access. Operators need explicit action and jurisdiction grants. Responders need current team membership and active case assignment. Check every object, field, export and history read in Express.

- **Rationale and assumptions.** A role alone cannot establish a jurisdiction or assignment.
- **Implementation permission and activation limits.** Build synthetic scoped identities. Use explicit origin allowlists, TLS and per-dashboard cookie scope. Reject wildcard credentialed origins and untrusted forwarded identity headers. Production bootstrap requires a named administrator, verified staff identity, custody and audited grants. Deny absent mappings.
- **Acceptance criteria.** Reassign a team or revoke a grant during a session. The next API call denies old access. A restricted Operator cannot grant roles.

### OD-03

**Location provenance** · Category B · DEFAULT SET

**SRS requirements** FR-CIT-05, FR-CIT-06, FR-LOC-01, FR-LOC-02, FR-LOC-03, FR-LOC-04, NFR-LOC-01, FR-CIT-02, FR-ADM-03, FR-SOS-06

**Audit** AUD-03, AUD-07, AUD-09

Accept GPS, manual pin, explicitly confirmed last-known or unavailable. Preserve accuracy and capture time. Treat fixes older than 120 s, over 100 m uncertainty or more than 15 s in the future as ineligible for automatic geographic decisions. Use OD-23 for proximity. For geographic verification require fresh corroboration and a scoped human decision with source and time. Review uncertain historical records individually.

- **Rationale and assumptions.** Intake remains possible during sensor failure.
- **Implementation permission and activation limits.** Build provenance capture and review. Hold location-dependent decisions on missing or disputed evidence.
- **Acceptance criteria.** Deny location, retry offline and verify no marker or geographic assignment. Confirm a manual fix retains its original provenance.

### OD-04

**Durable local queue** · Category A · DEFAULT SET

**SRS requirements** FR-OFF-01, FR-OFF-04, FR-OFF-05, FR-OFF-09, FR-OFF-10, FR-OFF-11, FR-OFF-12, NFR-RES-01, FR-OFF-02, FR-OFF-03, FR-OFF-06, FR-OFF-07, FR-OFF-08, NFR-RES-02

**Audit** §5 offline

Use encrypted SQLite on native with OS-keystore keys per account. Import JSON once by stable ID and verify before retiring the original. Web starts online-only until protected IndexedDB passes restart/eviction tests. Limit each queue to 100 items or 25 MiB. Reserve 10 slots for SOS. Stop accepting with a visible failure at capacity. Keep unacknowledged items for owner resolution. Purge acknowledged payloads after 24 h.

- **Rationale and assumptions.** Quotas must bound storage without erasing unsent emergencies.
- **Implementation permission and activation limits.** Implement local queue, SOS-first fair retry and per-attachment results. Retry transient failures from 5 s doubling with jitter to 15 min, pause after 10 attempts for visible manual retry. Permanent conflicts require owner resolution. Lock on logout.
- **Acceptance criteria.** Kill during import and replay. Preserve one item, stable identity and ownership. Exercise full disk, key loss, partial batch, 409, restart and account switch.

### OD-05

**Encrypted relay** · Category B · DEFAULT SET

**SRS requirements** FR-BT-08, FR-BT-09, FR-BT-10, FR-BT-11, FR-BT-12, FR-COM-02, FR-COM-03, FR-COM-07, FR-COM-08, FR-OFF-03, FR-OFF-04, FR-OFF-05, FR-OFF-06, FR-BT-01, FR-BT-02, FR-BT-03, FR-BT-04, FR-BT-05, FR-BT-06, FR-BT-07, FR-COM-01, FR-COM-04, FR-COM-05, FR-COM-06, NFR-SEC-03

**Audit** §5 offline

Allow enrolled keys only. Use signed envelopes encrypted to the gateway, authenticated peer links, stable IDs, original expiry ≤24 h, max 3 hops, 16 KiB per envelope and 100 pending per peer. Reject unknown time/key, replay, excess quota and tampering. Disable refresh by default. Stop forwarding on central receipt.

- **Rationale and assumptions.** A relay cannot verify central receipt or dispatch.
- **Implementation permission and activation limits.** Implement BLE, local Wi-Fi, Wi-Fi Direct and gateway adapters against fixtures. Enable each device/OS path only after enrollment, key rotation/revocation, permission, background and power tests. Gateway requires accountable custodian. Web relay unavailable by default.
- **Acceptance criteria.** Replay across hops, revoke a key, restart a gateway and cross expiry while offline. No new TTL or duplicate receipt. Show unavailable on unsupported hardware.

### OD-06

**Quick SOS and withdrawal** · Category A · DEFAULT SET

**SRS requirements** FR-CIT-03, FR-SOS-04, FR-SOS-05, FR-SOS-06, NFR-ACCESS-01, FR-CIT-08, FR-SOS-03, FR-OFF-03, FR-OFF-04, FR-OFF-05, FR-OFF-06, FR-LOC-01, FR-LOC-02, FR-LOC-03, FR-API-04

**Audit** AUD-07

Keep five-second arm and second explicit confirm. Support labelled keyboard and screen-reader actions with audible countdown and Cancel. Standard form stays separately available. Preparation may run at arm time. Send only information available at confirmation. After commit, withdrawal is an attributed request to staff and prior audiences.

- **Rationale and assumptions.** Explicit confirmation and separate withdrawal preserve history.
- **Implementation permission and activation limits.** Implement monotonic timer, one stable ID, cancel on backgrounding before confirmation and visible receipt states.
- **Acceptance criteria.** Race double tap, expiry and Cancel including keyboard/screen reader. No submission at or beyond deadline. Withdrawal retains incident and updates open inbox items.

### OD-07

**Forecast, news and cascading hazards** · Category B · DEFAULT SET

**SRS requirements** FR-INT-01, FR-INT-02, FR-INT-03, FR-INT-05, FR-INT-06, FR-INT-09, FR-CIT-09, FR-CIT-13, FR-ADM-09, FR-INT-04, FR-OBS-04, FR-OBS-05, NFR-DATA-01, NFR-DATA-02

**Audit** AUD-08, AUD-13

Use opt-in Open-Meteo forecast adapter, rounded coordinates, three days, 10 min fresh cache. Mark older cached forecasts stale with age for up to 6 h or provider validity, whichever ends first. Then show unavailable. Preserve conflicting sources separately. Require independent corroboration and scoped human review before promoting a news claim. Label cascading hazards as hypotheses with linked evidence.

- **Rationale and assumptions.** Provider outage and contradictory observations are visible to reviewers.
- **Implementation permission and activation limits.** Build with recorded responses. Live providers require coverage, terms, purpose and credentials where required. No silent substitution of simulation.
- **Acceptance criteria.** Exercise cache boundaries, conflicting reports, expired validity and outage. No official warning or assignment arises from a forecast or article.

### OD-08

**Road graph and A*** · Category B · DEFAULT SET

**SRS requirements** FR-ROUTE-01, FR-ROUTE-02, FR-ROUTE-03, FR-ROUTE-04, FR-ROUTE-05, FR-ROUTE-06, FR-ROUTE-07, FR-ROUTE-08, FR-ROUTE-09, FR-LOC-03, NFR-SAFE-02, NFR-SAFE-03

**Audit** §4 routing

Use a pinned, licensed regional OpenStreetMap extract candidate with bounds, checksum, import date, directed edges and permitted travel mode. Minimize estimated travel time with admissible A*. Exclude confirmed active closures. A stale/unverified closure makes the affected path ineligible for operational recommendation pending review. Define alternative diversity as length of candidate edges absent from the comparison path divided by candidate length. Scoped road authority supplies validity, recheck within 1 h. Recalculate on closure, graph change, deviation or user request.

- **Rationale and assumptions.** A route requires covered endpoints and known traversable edges.
- **Implementation permission and activation limits.** Build on synthetic graphs. Operational graph needs licence, validated coverage, speeds and closure authority. Show ETA assumptions and timestamp. Return up to two feasible alternatives differing on ≥20% of edge length from prior paths. Never guarantee safety.
- **Acceptance criteria.** Compare cost to Dijkstra. Close an edge and recompute. Test one path, no route, out-of-coverage and stale data. No fabricated alternative or straight-line ETA.

### OD-09

**Simulation-only RL** · Category A · DEFAULT SET

**SRS requirements** FR-AI-RL-01, FR-AI-RL-02, FR-AI-RL-03, FR-AI-RL-04, NFR-AI-01, NFR-AI-02, NFR-AI-03, NFR-AI-04, NFR-AI-05

**Audit** §4 intelligence

Model 4 is the primary RL rescue route optimizer. Keep allocation research separate. Use seeded synthetic graphs, closures, queues and capacities. Mask forbidden edges/actions. Start with tabular Q-learning, unit elapsed-time cost and one unit cost per waiting case per step. Compare against A* and deterministic allocation on common held-out seeds.

- **Rationale and assumptions.** A reproducible simulation supports comparison without operational authority.
- **Implementation permission and activation limits.** Build isolated experiments with no operational credentials. Live control requires a separate SRS revision.
- **Acceptance criteria.** Replay a seed, compare feasibility, delay and unmet need, and verify simulation outputs cannot mutate assignments or routes.

### OD-10

**Model 3, SOS priority and rescue team matching** · Category B · DEFAULT SET

**SRS requirements** FR-AI-RP-01, FR-AI-RP-02, FR-AI-RP-03, FR-AI-RP-04, FR-ADM-07, FR-RES-03, NFR-AI-05, NFR-AI-06

**Audit** AUD-07, AUD-08 and SRS §14 Model 3

Task 18 designates the OD-10 scope as Model 3 and includes asynchronous post-commit SOS priority. For each incident consider category, severity and competing demand. Filter teams by jurisdiction, specialization, availability, capacity and road feasibility. Baseline orders eligible teams by ETA, then distance and stable team ID. Order incidents by reviewed urgency then waiting time. Return candidate, priority, reasons, uncertainty and missing inputs.

- **Rationale and assumptions.** An incident-only artifact lacks team inputs. Its score cannot establish regional risk.
- **Implementation permission and activation limits.** Build offline matching comparisons. Operational advice requires OD-18 evaluation and current resource data. Scoped Operator records selection or override. Real dispatch uses DD-12.
- **Acceptance criteria.** Full, unsuitable, stale and out-of-area teams are withheld. Missing route inputs yield no reliable ranking. Compare missed urgent cases and subgroup wait times.

### OD-11

**Independent contribution verification** · Category B · DEFAULT SET

**SRS requirements** FR-ASSIST-03, FR-ASSIST-04, FR-ASSIST-05, FR-VER-01, FR-VER-02, FR-VER-03, FR-WAL-09, FR-VER-04, FR-WAL-04, FR-WAL-05, FR-WAL-06, FR-WAL-07, FR-WAL-08, FR-WAL-10, FR-WAL-14

**Audit** AUD-06, AUD-11, AUD-12

Separate assistance and ground evidence. Assistance requires completion plus recipient confirmation or independently corroborated alternative such as assigned responder evidence. An unrelated authorized verifier records evidence and reasons. Useful ground evidence adds timely, actionable, corroborated local detail within scope. Require a distinct contribution identity.

- **Rationale and assumptions.** Multiple observers may describe the same event without adding new evidence.
- **Implementation permission and activation limits.** Build evidence and conflict checks. Defer credit on insufficient evidence or conflicted reviewers. Posting also requires OD-12.
- **Acceptance criteria.** Exercise unreachable recipient, self-review, duplicate, genuinely new evidence and conflicting claims. Only independent verified contributions reach eligibility.

### OD-12

**Contribution points and recognition** · Category B · DEFAULT SET

**SRS requirements** FR-VER-01, FR-WAL-01, FR-WAL-04, FR-WAL-07, FR-WAL-09, FR-WAL-10, FR-WAL-14, FR-WAL-15, FR-LB-01, FR-LB-02, FR-VER-02, FR-VER-03, FR-VER-04, FR-WAL-02, FR-WAL-03, FR-WAL-05, FR-WAL-06, FR-WAL-08, FR-WAL-11, FR-WAL-12, FR-WAL-13, FR-PEN-01, FR-PEN-02, FR-PEN-03, FR-PEN-04

**Audit** AUD-11, AUD-12

Keep existing faculty assistance rule of 25 exercise points per independently verified match. Proposed development schedule for ground reports is 5 recognition points once per useful independently verified contribution, maximum 3 rewards and 15 points per contributor per UTC day, no rollover. Use server UTC posting date and enforce the source uniqueness and the cap atomically. Snapshot policy version and effective time. Use the existing Community Assistance wallet, ledger and history, with a distinct ground-credit transaction type and stable observation reference. No retroactive grant by default.

- **Rationale and assumptions.** Separate schedules preserve prior credits and limit duplicate incentives.
- **Implementation permission and activation limits.** Implement disabled ground policy and synthetic postings. Keep rewards disabled until explicit activation approval, independent Admin review, published terms, effective date, reconciliation and an appeal path are in place. DD-13 keeps the proposed 25-point penalty inactive. Badges use verified totals only. No cash value.
- **Acceptance criteria.** Race credits across daily cap and retry after lost receipt. One source earns once. Exercise the UTC boundary, fourth otherwise eligible report, and a denied or pending review. Observe zero ground credit with the gate off. Prior assistance balances and the combined history reconcile.

**Revision 1.4 · 2 December 2026.** Refined the ground schedule and posting contract for owner review. Activation approval is outstanding.

### OD-13

**Financial programs** · Category C · DEFAULT SET

**SRS requirements** FR-WAL-02, FR-WAL-03, FR-WAL-11, FR-WAL-12, FR-COMP-02, FR-COMP-05, FR-COMP-04

**Audit** §6 financial authority

Disable cash conversion, vouchers, withdrawals and real payments. In fixtures reserve once, release on failure and settle only with reconciled external transaction evidence. Separate eligibility, award, processing and settlement.

- **Rationale and assumptions.** No funded program, legal authority or payment provider is established.
- **Implementation permission and activation limits.** Build synthetic requests, appeals and settlement reconciliation. Real activity needs funded terms, competent authority, provider credentials, fraud/tax review and segregated approvals.
- **Acceptance criteria.** Simulate duplicate callbacks, timeout and failure. No double settlement, real transfer or paid label on award.

### OD-14

**Location retention and disclosure** · Category C · DEFAULT SET

**SRS requirements** NFR-PRIV-03, NFR-PRIV-05, NFR-PRIV-06, NFR-AUD-03, FR-LOC-04, FR-MP-04, NFR-PRIV-01, NFR-PRIV-04, NFR-SEC-04, FR-MP-01, FR-MP-02, FR-MP-03, FR-MP-05, FR-COMP-01, FR-COMP-02, FR-COMP-03, FR-COMP-04, FR-COMP-05

**Audit** AUD-02, AUD-09, §5 privacy

Exact incident location is available only to owner, assigned responder, scoped Operator and authorized audited Admin. Preserve active plus configurable 90 days after resolution. Reopening resumes active retention for data still lawfully held. Apply deletion/anonymization to replicas and exports. Record lawful holds with authority, expiry and review.

- **Rationale and assumptions.** Different evidence classes have different purposes and retention clocks.
- **Implementation permission and activation limits.** Build synthetic retention jobs and access tests. Live exceptional disclosure, erasure/holds and backup disposition require accountable authority and approved schedules. Reapply deletion markers on restore before access.
- **Acceptance criteria.** At cutoff remove exact coordinates from queries, caches and restored reads. Check each role and expired hold. Retain only non-identifying statistics.

### OD-15

**API ownership and replay** · Category A · DEFAULT SET

**SRS requirements** FR-API-01, FR-API-02, FR-API-03, FR-API-04, FR-COM-06, FR-INTG-04, NFR-INTEROP-02, FR-INTG-01, FR-INTG-02, FR-INTG-03, NFR-INTEROP-01

**Audit** AUD-03, AUD-04, AUD-07, AUD-09, §5 contracts

Express owns /api/v1 and validated schemas. Keep old aliases until all supported clients pass compatibility tests and one announced release cycle elapses. Scope stable action keys by owner, operation and ID. Store digest and immutable receipt for record lifetime, then a minimal tombstone for outstanding replay horizon. Expired/indeterminate keys require reconciliation. UTC server commit time, cursor by (time, ID), page 50 max 100, opaque unknown enums, optimistic revision checks.

- **Rationale and assumptions.** Intermittent clients can resend after a successful write.
- **Implementation permission and activation limits.** Implement aliases, typed errors and scoped service credentials. Prevent reuse after purge from silently creating a new action.
- **Acceptance criteria.** Replay same content for original receipt, different content for 409. Reject stale revisions. Previous client reads new optional fields. Bare 2xx cannot produce received status.

### OD-16

**Migration and ledger reconciliation** · Category C · DEFAULT SET

**SRS requirements** NFR-DATA-03, FR-API-03, FR-WAL-07, FR-WAL-10, FR-API-04, FR-LOC-04, NFR-INTEROP-02

**Audit** AUD-11, §4 storage

Use reviewed forward Prisma migrations with explicit backfill, counts, checksums, per-owner balance and source-ID comparisons. Rehearse empty and populated disposable MySQL plus restore/forward recovery. Logical wallet is a projection over immutable assistance ledger entries.

- **Rationale and assumptions.** An independent writable balance permits divergence.
- **Implementation permission and activation limits.** Design and rehearse on disposable authorized targets. Destructive changes and production migration need target confirmation, backup/restore evidence, scoped credentials and change authorization.
- **Acceptance criteria.** Interrupt and resume rehearsal, preserve every old credit/reversal link and balance. Abort rollout on any discrepancy.

### OD-17

**Production operations and recovery** · Category C · DEFAULT SET

**SRS requirements** NFR-PERF-01, NFR-AVAIL-01, NFR-AVAIL-02, NFR-OBSERV-01, NFR-AUD-03, NFR-SEC-02

**Audit** §5 operations

Stage separate Express, private workers, MySQL and both dashboards. Adopt §13 figures as rehearsal targets: p95 ≤2 s at 100 concurrent users over 30 min, 99.5% monthly, RTO 4 h/RPO 1 h. Encrypted hourly recovery points, daily backups, monthly isolated restore. Roll back on receipt loss, access breach or ledger mismatch.

- **Rationale and assumptions.** Test targets permit engineering without promising a public SLA.
- **Implementation permission and activation limits.** Build deploy/rollback packages. Production needs named release authority and on-call lead, approved host/region/budget, secrets custody, verified restore and explicit release authorization.
- **Acceptance criteria.** Measure latency/error rates and exercise failover. Restore histories, grants, unique receipts and ledger balances within targets. Record actual recovery loss and time.

### OD-18

**Evaluation and model promotion** · Category B · DEFAULT SET

**SRS requirements** NFR-AI-01, NFR-AI-03, NFR-AI-04, NFR-AI-05, NFR-AI-06, FR-AI-RV-01, FR-AI-RP-04, FR-AI-UDR-01, FR-AI-UDR-02, FR-AI-UDR-03, FR-AI-CORE-01, FR-AI-CORE-02, FR-AI-CORE-03, NFR-AI-02

**Audit** AUD-04, AUD-05, AUD-07, AUD-08

Use synthetic/de-identified, permitted versioned data. Split by event, place and time to avoid leakage. Compare each output against its own deterministic baseline. Require zero hard-constraint violations and no worsening of missed urgent cases, false accusations or subgroup harm on labelled holdout. Report sample size, uncertainty, calibration, coverage and abstentions. Insufficient samples prevent promotion.

- **Rationale and assumptions.** A score has meaning only for its evaluated task and population.
- **Implementation permission and activation limits.** Build repeatable evaluations. Independent domain, privacy and release reviewers must approve rights, task-specific thresholds, calibration and rollback before operational exposure. Disable on drift or failing safety metric.
- **Acceptance criteria.** Reproduce held-out results by hash, test missing evidence and subgroup regressions, roll back to labelled baseline/manual review. Demo accuracy alone fails promotion.

### OD-19

**Abuse limits and audit** · Category B · DEFAULT SET

**SRS requirements** NFR-SEC-07, NFR-SEC-09, NFR-AUD-03, FR-SOS-04, FR-API-04, FR-SOS-06, NFR-OBSERV-01

**Audit** §5 audit

Apply §13.1 rolling limits atomically. Normalize account keys, derive trusted source only from peer or configured proxy, expire timestamps at window boundary. Reconcile previously accepted keys before charging a new submission. Alert scoped reviewer on repeated throttling. Preserve local save on failure.

- **Rationale and assumptions.** Concurrency must not lose genuine submissions or disclose account existence.
- **Implementation permission and activation limits.** Build shared counters and redacted audit events. Human review precedes sanctions.
- **Acceptance criteria.** Race threshold and boundary requests across instances. Recover one accepted receipt at limit. Logs omit tokens, email challenges and coordinates.

### OD-20

**Incident lifecycle and assignment** · Category C · DEFAULT SET

**SRS requirements** FR-ADM-05, FR-ADM-06, FR-ADM-07, FR-ADM-10, FR-RES-03, FR-RES-04, FR-RES-09, FR-CIT-08, FR-ADM-08, FR-RES-07, NFR-AUD-01, NFR-AUD-03, FR-RES-06

**Audit** AUD-06, AUD-07

Use §12 transitions with revision checks. Scoped reviewer records corroboration and reason. Record reassignment by closing old assignment and opening new one atomically. Team acceptance, field progress and recommendation are separate events. Assigned responders submit attributed field updates and evidence. Scoped Operator decides final resolution. Reopening requires scoped reason and new review revision.

- **Rationale and assumptions.** A team suggestion or delivery receipt establishes no operational action.
- **Implementation permission and activation limits.** Implement workflow with synthetic cases. Real assignment/dispatch requires DD-12. No inferred acknowledgement.
- **Acceptance criteria.** Race contradictory decisions and reassign during readback. Old team loses access, citizen sees permitted history, responder alone cannot resolve.

### OD-21

**Community participation** · Category B · DEFAULT SET

**SRS requirements** FR-CIT-11, FR-CIT-12, FR-ASSIST-01, FR-ASSIST-02, FR-ASSIST-06, FR-OBS-05, FR-ASSIST-03, FR-ASSIST-04, FR-ASSIST-05, FR-OBS-01, FR-OBS-02, FR-OBS-03, FR-OBS-04, FR-RES-03

**Audit** AUD-09, AUD-11

Offer low-risk information, supplies or remote coordination. Record volunteer consent, scope and withdrawal. Admin reviews matches. Escalate hazardous tasks to trained personnel. Use OD-11 for completion evidence.

- **Rationale and assumptions.** Self-reported availability does not confer rescue credentials.
- **Implementation permission and activation limits.** Build offers and synthetic coordination. Field programs need local safeguarding authority.
- **Acceptance criteria.** Opening, offering, acceptance, confirmed completion and verified credit remain distinct. Withdrawal closes open offers.

### OD-22

**Report authenticity** · Category B · DEFAULT SET

**SRS requirements** FR-AI-RV-01, NFR-AI-05, NFR-AI-06, FR-OBS-04

**Audit** AUD-04, AUD-05

Return advisory Correct, Fake or Uncertain, and a separate duplicate indicator, with source features, score type, version, time and explanation. Map legacy artifact labels at the model boundary. OD-07 still governs acceptance into Model 2. Missing comparison set suppresses duplicate inference. Uncalibrated score is labelled model score. Abstain on unsupported input or missing essential evidence.

- **Rationale and assumptions.** A text classifier cannot authenticate a photo, location or intent.
- **Implementation permission and activation limits.** Build advisory validation jobs. OD-18 controls promotion. No automatic rejection, penalty or evidence overwrite.
- **Acceptance criteria.** Exercise four labels, absent duplicate context and outage. Reviewer can inspect the original and decide independently.

### OD-23

**Nearby SOS audience** · Category B · DEFAULT SET

**SRS requirements** FR-SOS-01, FR-SOS-02, FR-SOS-03, FR-NOTIF-01, NFR-PRIV-05, FR-CIT-10, NFR-NOTIF-01

**Audit** AUD-07, AUD-09, AUD-10

All reachable participating users within inclusive 5 km, without extra product opt-in. Use active verified account, permission and foreground GPS lease ≤120 s, accuracy ≤100 m at both ends, ≤15 s future skew. Include both uncertainty radii in distance bound. Staff queue receives eligible jurisdictional cases even if proximity fails. Teams see assigned cases only. No radius expansion.

- **Rationale and assumptions.** A stale fix can expose a person to the wrong audience.
- **Implementation permission and activation limits.** Build scoped inbox/fanout. External channels need lawful access and device permission. Send only coarse area, category, validity and verification state.
- **Acceptance criteria.** Exercise exact boundary, uncertain edges, expired leases and disabled push. Nearby failure leaves incident visible to scoped staff. No identity or precise map pin leaks.

### OD-24

**Registration and verification** · Category B · DEFAULT SET

**SRS requirements** FR-CIT-01, FR-API-04, NFR-SEC-07, NFR-SEC-09, FR-INTG-04, NFR-OBSERV-01

**Audit** AUD-01, §5 identity

Carry forward §13.1 exactly: email/password only, 10 handler attempts per trusted source per rolling 15 min, 3 committed challenges per mailbox/hour shared across initial/resend, 60 s cooldown, 30 min expiry. Resend needs password and authoritative pending status. Generic 202 for sensitive outcomes and post-commit delivery failure. Registration/resend/verification do not activate accounts.

- **Rationale and assumptions.** Authoritative state distinguishes pending registration from disabled accounts.
- **Implementation permission and activation limits.** Build with local mail capture. Trusted proxy and verified sender require deployment configuration. Account activation uses a separate authorized lifecycle action.
- **Acceptance criteria.** Race initial/resend, fail creation versus fail delivery and attempt resend on disabled account. Verify exact quota, expiry, generic response and unchanged activation.

### DD-01

**Citizen sessions and credentials** · Category A · DEFAULT SET

**SRS requirements** FR-CIT-01, NFR-SEC-05, NFR-SEC-08

**Audit** AUD-01

Count active authenticated Flutter citizen sessions per account including Flutter Web. Third successful login atomically revokes oldest by creation time then session ID. Exclude staff dashboards and expired sessions. Use existing Argon2id profile, 64 MiB, 3 passes, parallelism 4 and fresh 16-byte salt. Use 15-min access JWTs with server-side session checks, rotated single-use refresh tokens with 7-day absolute expiry. Keep existing valid credentials during migration. Legacy accounts without proof require verified enrollment. A user ID alone cannot issue a session. Use OS-protected native storage and secure HttpOnly SameSite cookies plus CSRF protection on Web.

- **Rationale and assumptions.** Revocation must work before token expiry.
- **Implementation permission and activation limits.** Implement account-scoped logout, revocation and owner session list. Live grants follow OD-02.
- **Acceptance criteria.** Race three logins, use evicted token on protected API, expire/logout, disable account and repeat with an unrelated citizen. Exactly two survive the initial race.

### DD-02

**Citizen profile and recovery** · Category B · DEFAULT SET

**SRS requirements** FR-CIT-01, NFR-PRIV-04, NFR-SEC-08, NFR-SEC-09

**Audit** AUD-02

Self-service edit optional display name (1–60 trimmed characters when set), language and non-emergency notification preferences. Read masked verified email and verification state. Deny role, jurisdiction, balance and verified-email edits. Email change requires reauthentication and verification of new mailbox. Password reset via verified email, hashed single-use 15-min challenge, generic reply, revoke sessions on success. Deactivation revokes all sessions. Recovery never reactivates an administratively disabled account.

- **Rationale and assumptions.** Account and recognition profiles serve separate audiences.
- **Implementation permission and activation limits.** Build scoped read/update, recovery and audited deactivation. Route erasure to authorized retention review and use local mail capture until sender approved.
- **Acceptance criteria.** Cross-account GET/PATCH denied, invalid field rejected and allowed change survives login. Replay expired/consumed reset. No privilege or activation change.

### DD-03

**Ground observation intake** · Category A · DEFAULT SET

**SRS requirements** FR-CIT-04, FR-CIT-07, FR-OBS-01, FR-OBS-02, FR-OBS-03, FR-OBS-06, FR-OBS-07, FR-API-04, NFR-SEC-06

**Audit** AUD-03

Separate ground intake from standard emergency reporting. Use FLOOD, FIRE, EARTHQUAKE, LANDSLIDE, ROAD_BLOCKAGE, MEDICAL or OTHER, description 10–2000 characters, observed time, source and optional location with capture time and accuracy. Require 1–5 camera or gallery JPEG or PNG photos for completion. Support preview, removal and feedback at the limit. Validate actual content, 600,000 bytes per photo, 3,000,000 total photo bytes before sanitization and excluding transfer encoding, and 12,000,000 decoded pixels per photo. Store sanitized derivatives under private access with metadata stripped. Change limits only through an approved specification revision.

- **Rationale and assumptions.** Location remains optional. When camera or gallery access prevents completion, show the reason and preserve the draft where supported. Standard Report and Quick SOS use their own submission criteria.
- **Implementation permission and activation limits.** Preserve text and photos on interrupted uploads and supported durable restart. Report per-photo status, retry the same submission ID, and return a completed receipt only after all declared evidence commits under OD-15. Real-person media needs DD-21 retention controls.
- **Acceptance criteria.** Test zero, one, five and six photos, exact size boundaries, denied permissions, disguised content, interrupted upload, restart and lost receipt. Invalid or incomplete evidence cannot complete. Equivalent replay returns one report. Changed content under an accepted ID conflicts. Ground reports emit no SOS.

**Revision 1.4 · 2 December 2026.** Supersedes the single optional photo default for this workflow. See SRS §11.1.1.

### DD-04

**Assessment jobs and extraction** · Category A · DEFAULT SET

**SRS requirements** FR-OBS-02, FR-OBS-04, FR-AI-RV-01, FR-AI-RV-02, FR-INTG-04, NFR-AI-01

**Audit** AUD-04, AUD-05

Commit report and pending job together. Worker claims a 60 s lease, times out inference at 10 s and retries transient failures up to three times with backoff. Fence writes with the current lease token. Unique result by report revision, task and engine version. Expose pending, running, assessed, failed and superseded. Extract category and attributed hazard mentions with text span, negation, uncertainty, time and source. Keep the OD-22 text classification attributed separately. Model 1 also evaluates the category and quality of every validated photo, compares text and images and records duplicate indicators, limitations, assessment time and component provenance. Preserve the text validator and evaluate reuse of the existing CLIP capability. Compare per-image failure and unavailable states.

- **Rationale and assumptions.** A phrase match may refer to a past, negated or disputed hazard.
- **Implementation permission and activation limits.** Build private service-authenticated workers and human readback. Classification confidence, consistency and EXIF are insufficient to establish authenticity, factual correctness, capture time or location. AI does not authorize verification, dispatch, rewards or sanctions.
- **Acceptance criteria.** Compare “road blocked”, “road is not blocked” and ambiguous text. Kill worker and race lease recovery. Only one current result, earlier versions retained. Report commit and independent Admin review work during outages. Exercise all photos in a revision and confirm a partial assessment is visible.

**Revision 1.4 · 2 December 2026.** Adds multimodal ground assessment and keeps DD-07 area risk separate.

### DD-05

**Ground evidence exchange and history** · Category B · DEFAULT SET

**SRS requirements** FR-OBS-03, FR-OBS-04, FR-OBS-06, FR-OBS-07, FR-WAL-15, FR-VER-03, FR-VER-04, FR-CIT-08

**Audit** AUD-06, AUD-09, AUD-12

A scoped Admin independent of the contributor reviews the description, every submitted photograph, both assessment modalities and available location and time. The Admin may verify usefulness, reject, request more information, mark unable to verify, or confirm false with contradictory evidence. Request specifies missing fact and citizen-safe reason. Only original reporter may append text or sanitized media to that revision. Return to review. Preserve actor, time, private rationale, evidence version and public explanation. Notify own inbox on request and outcome.

- **Rationale and assumptions.** New evidence can correct a finding. Falsehood alone does not establish intent.
- **Implementation permission and activation limits.** Build revision-checked workflow, private notes and reporter history. Preserve role restrictions. An Operator cannot provide the independent Admin verification required for a ground reward. Fact review has no direct wallet side effect. A separately authorized reward action uses the existing ledger and displays the daily cap state under OD-12.
- **Acceptance criteria.** Race two reviewers. One stale revision fails. Citizen can answer and see history without private notes. All factual outcomes alone generate zero debits.

**Revision 1.4 · 2 December 2026.** Specifies Admin verification for this workflow and the independent reward authorization boundary.

### DD-06

**Emergency intake and individual triage** · Category B · DEFAULT SET

**SRS requirements** FR-SOS-02, FR-SOS-04, FR-SOS-06, FR-ADM-05, FR-API-04, FR-AI-RP-01/04, NFR-AI-01

**Audit** AUD-07

Confirmed Quick SOS and high/critical standard emergencies commit incident, history, initial urgency and eligible escalation work before receipt. Initial HIGH unless reported CRITICAL. Staff queue remains available for every accepted incident. Separate job keyed by incident and rule version uses reported category, severity and location quality. Return suggested urgency, reasons and uncertainty. No automatic downgrade. Missing model retains initial priority and manual review. Retry under DD-04.

- **Rationale and assumptions.** An emergency can be reviewed immediately even when inference or nearby targeting fails.
- **Implementation permission and activation limits.** Build isolated triage and staff override with reason. No pre-assignment team broadcast. Do not defer intake for inference or external channels.
- **Acceptance criteria.** Disconnect all workers, commit once and replay. Staff see initial urgency. Later assessment includes engine/time and scoped team recommendations when eligible team data is available. Check assigned responder view and monitor pending age after 60 s.

### DD-07

**Model 2 weather and disaster intelligence baseline** · Category B · DEFAULT SET

**SRS requirements** FR-AI-WI-01/02, FR-INT-02, FR-INT-03, FR-INT-05, FR-INT-06, FR-INT-09, NFR-AI-05

**Audit** AUD-08

The target Model 2 combines time- and measurement-aligned provider observations with accepted report revisions. Draft scope uses the existing audience service. Independent authorization is required for publication. The internal risk fixture baseline uses a coarse 5 km grid cell, past 24 h of reviewed nonduplicate reports and a current forecast valid for the next 6 h. Require complete query coverage, ≥5 independent contributors and explicit weather hazard indicator from a versioned source rule. Return elevated when hazard present and ≥2 corroborated reports identify the same hazard, otherwise no elevated signal under this rule. Missing hazard field, sparse, stale or truncated inputs yield unavailable. Record cell, window, validity, provenance, counts, coverage, version and uncertainty. No probability or all-clear.

- **Rationale and assumptions.** Counts alone or incident-priority output cannot measure area risk.
- **Implementation permission and activation limits.** Implement transparent synthetic fixtures. No operational publication without rights, validated geography and thresholds, held-out spatial/temporal evaluation and authorized human publisher.
- **Acceptance criteria.** Hold counts fixed and vary weather, freshness, duplicate status and truncation. Sparse cohorts yield unavailable. No individual coordinates, assignments or official warning.

### DD-08

**Citizen inbox** · Category A · DEFAULT SET

**SRS requirements** FR-CIT-09, FR-CIT-10, FR-NOTIF-01, FR-SOS-03, NFR-NOTIF-01

**Audit** AUD-09

Order private entries by server event time and ID. Unique recipient/event/revision. Preserve opened, explicit acknowledgement, offer/decline and withdrawal separately. Nearby response expires after 30 min or earlier closure. Amendments update recipients already reached, including withdrawn/out-of-scope items with minimal tombstones. Preferences control optional channels and ordinary topics subject to OD-23.

- **Rationale and assumptions.** A user opening a message proves neither volunteering nor dispatch.
- **Implementation permission and activation limits.** Build authenticated owner-only inbox and event history.
- **Acceptance criteria.** Replay across two accounts, open then withdraw, expire and attempt late offer. One entry per revision per eligible user, denied cross-account read.

### DD-09

**Device push and mail** · Category B · DEFAULT SET

**SRS requirements** FR-NOTIF-01, FR-SOS-03, FR-CIT-10, NFR-NOTIF-01, NFR-SEC-08

**Audit** AUD-10

Bind permissioned push token to user, device, environment and current session. Rotate atomically, invalidate on logout, reassignment, revoke or permanent provider error. Send generic wake-up payload and fetch content after auth. Invalidate pending attempts atomically when a binding changes. Track per-device attempts, provider acceptance, device acknowledgement and explicit user action separately. Use outbox unique by event, channel and binding. Retry transient push/mail failures at 1, 5 and 15 min only while event/challenge valid. Permanent failures stop. Retry same challenge without creating quota events.

- **Rationale and assumptions.** Shared devices and ambiguous timeouts make inferred delivery unsafe.
- **Implementation permission and activation limits.** Build fake transports and mail sink. Production requires provisioned provider, verified sender, consent, budget and real-device receipt tests. SMS unavailable until separately provisioned.
- **Acceptance criteria.** Rotate and reassign device mid-retry. No message reaches former binding. Provider 2xx records acceptance only. Retry never extends code expiry.

### DD-10

**Official warning publication** · Category C · DEFAULT SET

**SRS requirements** FR-INT-01, FR-INT-02, FR-INT-04, FR-INT-08, FR-INT-09

**Audit** AUD-13

Default to no authorized official feed. Require allowlisted competent issuer, authenticated transport, verified issuer identity, jurisdiction, issued/valid times, advisory ID and revision/cancellation chain. Quarantine conflicting or unverifiable messages. Expired messages remain labelled history.

- **Rationale and assumptions.** A trusted forecast or platform publisher has no government publication authority.
- **Implementation permission and activation limits.** Implement mock ingestion with explicit simulation labels. Official publication requires authenticated source agreement, rights, coverage and authorized release controls.
- **Acceptance criteria.** Reject unknown issuer, expired validity and older correction. Feed outage shows unavailable or dated cache. Admin messages retain platform source.

### DD-11

**Platform alert lifecycle** · Category B · DEFAULT SET

**SRS requirements** FR-ADM-09, FR-INT-04, FR-INT-07, FR-INT-08, FR-NOTIF-01

**Audit** AUD-13, AUD-09

Scoped Admin drafts area, validity, content and severity, publishes version, revises with optimistic concurrency, withdraws/resolves with reason. Drafts private, expiration automatic, recipient eligibility uses valid geography. Label Admin publications as ResQ-Safe platform alerts throughout. Preserve history and propagate changes to prior recipients.

- **Rationale and assumptions.** Publisher and geographic eligibility determine what a citizen may see.
- **Implementation permission and activation limits.** Build synthetic publishing and area fixtures. Real publication requires publisher grant, lawful targeting and active jurisdiction.
- **Acceptance criteria.** Hidden draft, stale update, boundary, expiry and withdrawal after opening retain correct visibility, provenance and history.

### DD-12

**Real dispatch** · Category C · DEFAULT SET

**SRS requirements** FR-ADM-07, FR-RES-03, FR-RES-05, FR-RES-07, FR-RES-09, NFR-SAFE-01

**Audit** AUD-07, §6 dispatch

Require verified eligible case/location, scoped Operator, confirmed responsible team, capacity and authorized operational channel. Unknown/stale availability is ineligible. Require explicit operator action and independent channel/team evidence of receipt and response.

- **Rationale and assumptions.** Neither a model nor an API receipt establishes that a rescue unit has acted.
- **Implementation permission and activation limits.** Build simulation, acknowledgement and handoff history. Real dispatch requires delegated emergency authority, operational protocol, credentials and live team confirmation.
- **Acceptance criteria.** Failure before acknowledgement leaves delivery unknown. No citizen, worker or model can dispatch. Reassignment revokes old team scope.

### DD-13

**Sanction, shortfall and appeal** · Category C · DEFAULT SET

**SRS requirements** FR-PEN-01, FR-PEN-02, FR-PEN-03, FR-PEN-04, FR-WAL-07, FR-WAL-08, FR-WAL-10

**Audit** AUD-12, AUD-06, AUD-11

Keep proposed fixed 25-point ground debit inactive. Require proven deliberate misuse, private evidence, notice of allegation and accessible response/appeal for 30 days from evidenced notice. Separate sanction authorizer from contributor and fact finder. Appeal reviewer independent of all prior decisions. Provide a citizen-visible case reference, safe reason, policy version, proposed amount and deadline. Allow the citizen to append evidence and track submitted, under review, upheld, amended or overturned states. Record conflicts, reasons, deadlines and disposition. Hold execution during response/appeal. For balance below 25 decline entire debit, no debt, partial debit or later collection. One sanction per logical report. Overturn a posted sanction by one immutable linked correction.

- **Rationale and assumptions.** A factual false finding can reflect honest error. An unexercisable appeal cannot support a sanction.
- **Implementation permission and activation limits.** Build disabled workflows and synthetic fixtures. No actual debit absent formally adopted prospective policy, delegated independent authority, evidenced notice and working appeal, review and correction. AI suspicion, pending review, rejection and insufficient evidence never qualify.
- **Acceptance criteria.** With gate off test every outcome for zero debits. With fixtures, test no notice, conflicted reviewer, timely appeal and balances 24/25/26. Race posting and appeal replay. Preserve original and exactly one correction.

**Owner authorization · 2 December 2026.** The later owner decision authorizes operational configuration of OD-12 and DD-13 for the community scope. Apply the documented five-point ground reward and cap, 25-point false-report deduction for proven deliberate misuse, 30-day window from evidenced notice and whole-debit refusal on shortfall. The earlier inactive wording records the state before this decision. Actual posting uses the effective deployment policy, named and independently scoped reviewers, and the retained review, notice, appeal and reconciliation controls.

### DD-14

**Private recognition** · Category B · DEFAULT SET

**SRS requirements** FR-LB-01, FR-LB-02, FR-WAL-08, FR-WAL-13

**Audit** §6 recognition, AUD-11

Private contribution profile by default. Explicit alias opt-in for monthly UTC and overall rankings from verified net points. Tie equal totals at equal rank. Omit exact location, evidence and case links. Allow immediate opt-out. Version badge thresholds and use no public ranking for sanctions.

- **Rationale and assumptions.** A public contribution trail can identify vulnerable people.
- **Implementation permission and activation limits.** Build scoped profiles, synthetic rankings and nonmonetary catalogue. Production display needs consent and audience controls.
- **Acceptance criteria.** Opt out after a linked correction. Totals reconcile and public list drops alias without deleting private history.

### DD-15

**Missing persons and safeguarding** · Category C · DEFAULT SET

**SRS requirements** FR-MP-01, FR-MP-02, FR-MP-03, FR-MP-04, FR-MP-05

**Audit** §6 full platform

Accept restricted case, consent/guardian evidence, photo and private sightings. Deduplicate for human review, verify match, restrict search to assigned staff and close or reopen with reasons. Prohibit public identity/photo search by default. Exceptional disclosure needs documented purpose, verified authority, minimum fields, expiry and independent safeguarding approval.

- **Rationale and assumptions.** An inaccurate match or disclosure can endanger the subject.
- **Implementation permission and activation limits.** Build protected synthetic case and redaction tests. Real sensitive disclosure requires competent authority, guardian/lawful basis where applicable and approved retention.
- **Acceptance criteria.** Attempt direct media access and cross-case search. Unverified sighting cannot publish identity or close case. Revoked case grant blocks download.

### DD-16

**Relief inventory and recovery** · Category B · DEFAULT SET

**SRS requirements** FR-REC-01, FR-REC-02, FR-REC-03, FR-REC-04, FR-LIFE-01, FR-LIFE-02

**Audit** §6 full platform

Track food, water, shelter and essential supplies by owning agency, unit, location and last count. Authorized custodian reserves available units against an assessed need. Separate allocation, handover, recipient confirmation and reconciliation. Recovery uses named owner, milestone, due date, evidence and independent closure review across disaster stages.

- **Rationale and assumptions.** Allocation does not prove distribution or recovery.
- **Implementation permission and activation limits.** Build synthetic requests, inventories and milestone tracking. Live allocation requires delegated custodian and eligibility policy.
- **Acceptance criteria.** Concurrent reservations cannot overspend. Missing receipt leaves handover unconfirmed. Missed milestone remains open and attributable.

### DD-17

**Compensation authority** · Category C · DEFAULT SET

**SRS requirements** FR-COMP-01, FR-COMP-02, FR-COMP-03, FR-COMP-04, FR-COMP-05

**Audit** §6 full platform

Accept scoped applications, evidence requests and revisions. Version scheme, eligibility and delegated geography. Independent reviewer handles appeals and records reasons. Default eligibility unknown without an authorized scheme. Show approved, processing and paid separately.

- **Rationale and assumptions.** Scheme rules and payment evidence belong to the competent authority.
- **Implementation permission and activation limits.** Build synthetic cases only. Real eligibility decisions require delegated authority and approved terms. OD-13 gates payment.
- **Acceptance criteria.** Deny cross-case documents, route incomplete claim for evidence, replay resubmission, appeal and reconcile. Approval without settlement never shows paid.

### DD-18

**Learning and conditional polls** · Category B · DEFAULT SET

**SRS requirements** FR-LEARN-01, FR-LEARN-02, FR-LEARN-03, FR-POLL-01, NFR-ACCESS-01

**Audit** §6 full platform

Provide versioned, accessible, offline-readable reviewed learning content with source, reviewer, language, expiry and current official guidance link. Staff withdraw outdated content. Polls remain conditional, voluntary, geographically scoped, single response per eligible account/revision, closing time and aggregate-only results with ≥5 respondents.

- **Rationale and assumptions.** Educational content needs stewardship. Poll responses do not verify hazards.
- **Implementation permission and activation limits.** Build synthetic content and poll fixtures. Real advice needs competent editorial review. Poll activation needs purpose, consent and accountable publisher.
- **Acceptance criteria.** Expired offline content shows age/withdrawal on refresh. Repeat vote, closed poll and sparse result do not change published totals or trigger dispatch.

### DD-19

**Analytics and central AI** · Category B · DEFAULT SET

**SRS requirements** FR-AI-UDR-01, FR-AI-UDR-02, FR-AI-UDR-03, FR-AI-CORE-01, FR-AI-CORE-02, FR-AI-CORE-03

**Audit** §4 additional intelligence

UDR and contract integration support the four models. Start UDR with authorized aggregate counts by coarse area/time/category. Suppress cohorts <5 and differencing queries that reveal a person. Human analyst reviews summaries. Default to direct module contracts. Optional central integration is a read-only broker enabled only for a documented multi-module consumer. Preserve individual results, versions, disagreement and abstention.

- **Rationale and assumptions.** Joining outputs can obscure evidence and disclose individuals.
- **Implementation permission and activation limits.** Build deterministic analytics and isolated broker tests. Real-person analytics needs purpose and data rights. Broker has no operational write grants.
- **Acceptance criteria.** Inject one module outage or contradiction. Other results remain attributable. Test sparse and overlapping cohorts and denied raw-data access.

### DD-20

**Accessibility and device support** · Category A · DEFAULT SET

**SRS requirements** NFR-USE-01, NFR-USE-02, NFR-ACCESS-01, NFR-PERF-01, FR-BT-08

**Audit** §5 usability

Start with English, labelled controls, keyboard, scalable text, adequate contrast and explicit uncertainty. Test TalkBack on Android, VoiceOver on iOS and keyboard/screen reader on supported Web build. Record OS, model, browser and app version per capability. Test foreground first. Background relay requires separate evidence.

- **Rationale and assumptions.** Framework availability alone cannot establish support.
- **Implementation permission and activation limits.** Implement accessible fallback and capture physical device results. Unsupported capability is visibly unavailable.
- **Acceptance criteria.** Complete report, accessible SOS confirmation/cancel and queue readback on each claimed surface. Measure battery use for 1 h versus standby, with ≤5 extra percentage points as rehearsal target.

### DD-21

**Monitoring, incident response and evidence retention** · Category B · DEFAULT SET

**SRS requirements** NFR-AUD-01, NFR-AUD-02, NFR-AUD-03, NFR-OBSERV-01, NFR-PRIV-03, NFR-AVAIL-02

**Audit** §5 governance

Log correlated IDs, UTC times, outcomes and role, redact tokens, payloads and exact positions. Append-only write role, independent audit reader and audited reads. Stage 90-day audit retention, 30-day backup expiry. Drop invalidated push tokens immediately. Purge ground attachments and person-linked model inputs/results 30 days after final review/appeal absent lawful hold. Isolate detected leak, revoke access, preserve minimized evidence and escalate to designated incident lead.

- **Rationale and assumptions.** Coordinate retention under OD-14 cannot be copied to every data class.
- **Implementation permission and activation limits.** Build fixtures and alert on any lost receipt, forbidden sensitive read succeeding, oldest unclaimed SOS >60 s or provider error rate >5% over 5 min with ≥20 attempts. Real retention, notification duties and on-call contacts need local legal/operational authority.
- **Acceptance criteria.** Reconstruct delayed event and provider failure from redacted logs, trigger alert, enforce hold/expiry and restore without reviving deleted data.

### DD-22

**Surge and evidence gates** · Category A · DEFAULT SET

**SRS requirements** NFR-PERF-01, NFR-RES-02, NFR-MAINT-01, NFR-OBSERV-01

**Audit** §5 scale and testing

Use synthetic 100 concurrent users for 30 min, including a 5-min burst at 10 incident submissions/s, 100 eligible inbox recipients per event and 10 concurrent maximum-size uploads. Bound worker batches at 25 with fair scheduling. Pause optional analytics and surface backlog before starving intake. Measure receipt p95 ≤2 s excluding upload transfer. Target initial worker pickup ≤60 s under nominal load.

- **Rationale and assumptions.** Averages conceal queue starvation and receipt loss.
- **Implementation permission and activation limits.** Build load fixtures and record build, role, supported device, fixture hash, expected/actual and responsible reviewer for each enabled §15.2 row. Production capacity requires measured sizing.
- **Acceptance criteria.** Disable inference and notification workers during burst. Zero lost committed receipts, zero duplicate incidents, visible queue age and eventual reconciled fanout after restart.
