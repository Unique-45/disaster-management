# Full platform completion roadmap

The [SRS §16](../project-overview/SRS.md#16-development-strategy-implementation-phases-and-delivery-roadmap) governs phase order. Task 4 exercised the integration gate across the current build. The [compliance matrix](FULL_SRS_COMPLIANCE_MATRIX.md) records every primary ID and its remaining acceptance work. Phase 1 remains the first open exit.

| Phase | Remaining delivery and gate | Required evidence |
|---|---|---|
| 1. Core foundation | Connect approved hosted recovery delivery. Complete hosted cookie and physical-device DD-01 acceptance. Task 6 implemented refresh rotation and platform-protected citizen session storage. The local recovery, session list and remote revocation landed in Task 5. Implement named staff invitations, MFA, scoped Operator grants, field projections, protected audit, and versioned contract ownership. | Complete role, field, revocation and jurisdiction matrix. Test migration/restore with representative legacy fixtures, privacy boundaries, and contract compatibility across supported clients. |
| 2. Emergency reporting and response | Complete device/GPS/media acceptance, verified assignment including reassignment, and role-scoped notifications. Keep recommendation, assignment, dispatch and closure distinct. | Confirm gesture, no-location intake, evidence visibility, role permissions, revoked access, notification failures, and explicit human closure. Real dispatch requires the authority in DD-12. |
| 3. Offline and nearby transport | Implement policy-compliant bounded backoff, queue protections, partial attachments, approved Bluetooth/local Wi-Fi and gateway trust, and hop-specific receipts. | Real-device matrix for interrupted sync, key revocation, packet expiry, deduplication and reconnection. |
| 4. Situational information and routes | Bind approved issuers and geographic coverage. Establish authorized road graph, verified closures, feasible alternatives and provenance. Task 7 added the DD-07 Admin fixture baseline. Connect and validate operational inputs before publication. | Run field-specific source, staleness, no-route, road constraints, coverage, abstention and map display checks. |
| 5. Intelligence | Evaluate and promote the Task 7 OD-10 fixture matcher only after authorized resource feeds and OD-18 evidence exist. Implement authorized analytics and governed orchestration. Keep RL as an independent simulator. | Versioned permitted datasets, comparable baselines, calibration, fairness review, operator overrides and controlled rollback. |
| 6. Community and restricted cases | Task 9 exercised an independent alternative-evidence path on the existing ledger. Complete the operational fallback policy and reward appeals. Extend the Task 7 scoped missing-person exercise with approved case, media and guardian policy. Require independent review for adverse actions. | Verify wallet reconciliation, audit and institutional approvals. Validate purpose-bound disclosures, reviewed sightings and recipient authority on synthetic cases. |
| 7. Relief and recovery | Task 9 added isolated inventory, allocated relief, compensation review/appeals and recovery milestones. Complete delegated live roles, scheme configuration, protected documents, verified settlement, approved learning and retention. | Verify logged grants, independent financial authorization, idempotent settlement, offline learning content and deletion/hold enforcement. |
| 8. Release | Establish controlled staging, dependency monitoring, capacity testing, recovery automation, and release ownership under OD-17. | Production-equivalent operations rehearsal, p95 and capacity evidence, restore within RTO/RPO, documented rollback and named release approval. |

The [acceptance report](../project-overview/FINAL_ACCEPTANCE_REPORT.md) gives current local build, test and deployment evidence.

## Task 5 dependency review for the 37 blocked IDs

The following dependencies govern implementation order. For each row, fixture work can proceed before operational activation when the prerequisite code exists.

| Blocked IDs | Dependency and type | Work that can proceed independently |
|---|---|---|
| FR-BT-01/02/03/04/05/06/07/09/10/11/12, FR-COM-02/03/04/05/07/08 | Architecture and hardware. Enrolled, revocable peer trust, an accountable gateway, supported BLE/Wi-Fi adapters and real-device transport/receipt evidence. | Implement envelopes, size and expiry validation, relay limits, duplicate suppression, receipt-state transitions and gateway idempotency using isolated peers. |
| FR-BT-08 | Hardware and acceptance. Identify the supported physical OS/device/permission/background execution matrix. | Prepare and execute a scripted compatibility checklist when devices are available. |
| FR-INT-05 | Policy and external evidence. DD-07 evidence, coverage, reviewed cascading relationships, validity and thresholds. | Implement an abstaining calculation against authorized synthetic evidence and retain evidence provenance. |
| FR-ROUTE-01/04 | Data rights and technical service. Approved graph, reliable closures and route cost/variation policy. | Implement and check coverage rejection, constraint handling and alternative separation on synthetic graphs. |
| NFR-AI-05, FR-AI-RP-04 | Evaluation and operational data. Approved evaluation sets, capability/availability inputs, fairness policy and OD-18 sign-off. | Build the eligibility filter, comparison baseline, explanation and abstention tests without operational use. |
| FR-ASSIST-02, FR-WAL-13 | Architecture and provider credentials. Role/event targeting and approved notification channel evidence. | Use the existing event and ledger sources to implement scoped, idempotent lifecycle enqueue and truthful channel states. |
| FR-VER-01 | Policy. Independent usefulness and verification criteria and approved versioned points policy. | Test decisions and ledger eligibility in isolated fixtures with posting disabled for operational reports. |
| FR-WAL-12 | Financial policy and external provider. Funded authorization, restricted reserve/settlement roles, provider identifiers and reconciliation. | Develop reservation and reconciliation tests against a test ledger with exercise-only amounts and provider responses. |
| FR-PEN-01/02/03/04 | Policy and authority. Independent case ownership, hearing and appeal roles, sanction thresholds and conflict rules. | Implement exercise-only case/history and conflict checks around the existing ledger. Keep sanction execution gated. |
| FR-MP-04 | Policy and privacy. Named disclosure authority, recipient verification, approved retention and emergency controls. | Implement protected exercise records, purpose checks, access audit and timed deletion fixtures. |
| FR-COMP-04/05 | Policy and financial integration. Authorized decision roles, eligibility rules, audit, approved settlement evidence. | Implement exercise case states, decision history and denial of unsupported settlement transitions. |
| NFR-PRIV-06 | Retention policy and technical evidence. Approved authoritative clocks, hold handling, purpose-bound field access and audit retention. | Build a synthetic redaction/recovery fixture and audit reconciler. |
| NFR-PERF-01, NFR-AVAIL-01 | Infrastructure and release approval. Representative staging topology, load targets, monitored failover and recovery ownership. | Build synthetic load fixtures. Record local receipt latency and timed restore before production-equivalent rehearsal. |

### Task 7 follow-up

FR-AI-RP-04 and FR-MP-01/02/03/05 gained tested synthetic coverage. The 37-row Task 5 dependency review above describes that earlier baseline. Task 7 leaves 36 requirements classified BLOCKED. The Task 7 workbench does not provide a licensed routing graph, operational route alternatives, evaluation on authorized regional data, or approved protected missing-person media and disclosure.

### Task 9 continuation

Prioritize the delegated custodian and compensation scheme policy, secure document custody and approved recipient notification. Synthetic allocation and review can already be rehearsed. The real compensation authorization, verification and provider settlement dependencies remain open. Task 9 moved 11 IDs into TESTED PARTIAL and leaves 34 requirements classified BLOCKED.
