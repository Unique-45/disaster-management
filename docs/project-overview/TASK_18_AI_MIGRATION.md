# Task 18 four-model AI architecture migration

**Date** 2 December 2026  
**Disposition** The owner-authorized architecture migration and local contract verification are complete. Production implementation, provider and device acceptance, and Phase 5 exit remain open. SRS revision 1.6 awaits formal approval as a complete baseline.

## Architecture and requirements

| Model | Previous allocation | Official allocation under revision 1.6 |
|---|---|---|
| 1 | Multimodal ground assessment with legacy text labels and duplicate suggestions | Disaster and Weather Report Verification. Preserve original evidence/history and independently attributed review. Output Correct, Fake or Uncertain as advisory, with separate duplicate indicators. Eligible reviewed distinct reports feed Model 2. |
| 2 | SRS rescue team matching and priority. Prototype area-risk label. | Actual Weather and Disaster Intelligence. Combine approved provider observations with accepted reports, record attribution and uncertainty and authorize targeted alerts through the existing notification system. |
| 3 | Separate individual SOS triage and team matching contracts. One earlier proposal gave conventional routing this number. | SOS Priority and Rescue Team Matching. Persist and enqueue nearby help independently of inference. Assess priority and eligible teams asynchronously. The separate Rescue Team Dashboard reads scoped priority. Authorized personnel retain assignment and dispatch. |
| 4 | Independent RL simulation workstream | Reinforcement Learning Route Optimization. Compare policy output against A*, preserve fallback provenance, and isolate unvalidated routing research from dispatch. |

The [model inventory](../architecture/FOUR_MODEL_AI_INVENTORY.md) records the inspected directory tree, all source files, the data and artifact digests, dependencies, algorithm, contract and missing functionality. The [architecture](../architecture/FOUR_MODEL_AI_ARCHITECTURE.md) gives the flow, schemas, RL formulation, promotion criteria and exact test mappings.

Compared with the revision 1.5 supplement at HEAD, 224 IDs were preserved and 226 normative and acceptance IDs were verified unique and equal. Seven existing requirement definitions and acceptance rows changed. The remaining 217 definitions and acceptance rows are byte-for-byte identical. FR-COMP-06 remains the pending revision 1.5 proposal.

- **Modified** FR-AI-RV-01, FR-AI-RP-01, FR-AI-RP-04, FR-AI-RL-01, FR-AI-RL-03, FR-AI-RL-04 and NFR-AI-06.
- **Added** FR-AI-WI-01 and FR-AI-WI-02.

## Code and integration delivered

| Surface | Change and reused implementation |
|---|---|
| Model 1 and private FastAPI | `resq_ai_demo/private_api.py` and `ground_evidence.py` restore the Express-consumed contract using the existing persisted artifacts and current Python prototype. `app.py` resolves artifacts relative to the source. `pipeline.py` verifies the local CLIP artifact hashes and bounds image decoding. The Express launcher now starts the replacement private module. |
| Ground history and Admin Dashboard | `backend/src/services/groundAssessment.service.ts` adds the versioned composite advisory to the existing assessment JSON. `dashboard/src/components/GroundAssessmentHistory.tsx` shows it alongside historical text evidence, with older records still supported. Existing report intake, fenced worker, exact uploaded-file duplicate signals, independent review and wallet policies remain the authority. |
| Model 2 | `pipeline.py` fuses comparable forecast or measurement fixtures with accepted, distinct ground evidence. It filters stale, ambiguous, out-of-area and wrong-kind input, flags conflicts, and reports unavailable. `weather_sources.py` adds a configuration-gated authenticated preview across two forecast services. The preview aligns time and units and has no publication action. |
| Model 3 | `pipeline.py` adds a combined synthetic advisory contract with current candidate eligibility, jurisdiction, specialization, capacity and feasible route filtering. It preserves initial urgency when the suggested band is lower. The existing Express SOS, nearby jobs, authority escalation, triage worker and assigned-only Rescue Dashboard provide the connected baseline. |
| Model 4 | `pipeline.py` versions and labels the synthetic Q-learning and conventional methods. Invalid closure references, disconnected routes and learner failure have explicit outcomes. Existing Express conventional routing stays the operational boundary. |
| Runtime and tests | `requirements.txt`, `ai.ts`, `test_all.py`, `backend/tests/groundModelContract.test.ts` and the Python README reflect the runnable paths. `backend/scripts/demo-start.sh` switches the module entry point without changing existing Express URLs. |

**API and database** The existing Express API and private validation, priority and ordered ground-assessment wire contracts remain compatible. New isolated contracts are the weather forecast preview and combined synthetic SOS preview. The weather fixture DTO now requires an explicit time, measurement kind and scoped evidence. The existing MySQL JSON assessment stores two additive advisory fields. No schema or migration was needed. The existing SOS, notification, wallet, offline queue, custody and audit systems provide their existing records and boundaries. The saved datasets, checkpoints and artifact hashes were preserved.

**Documentation** Updated SRS, Default Owner Decisions, Implementation Progress, Demo Progress, Demo Runbook, SRS Additive Gap Audit, Phase Implementation Backlog and Project Progress. The system architecture, gap and blocker records, audit/traceability pointers and historical run instructions now reference the revised scope. The separate pre-existing Task 18 Android implementation report retains its original evidence.

## Executed verification

| Verification | Result |
|---|---|
| Python synthetic component suite | 10 passed. Covers saved classifier labels, ordered photo integrity, weather evidence filters, matched provider units and intervals, unavailable data, SOS eligibility and RL fallback. |
| Private service loopback | Six checks passed against the existing TypeScript client, including authentication, two saved-artifact predictions, five ordered unreadable evidence slots and the disabled provider preview gate. |
| Pinned CLIP | A synthetic JPEG was classified locally with artifact checksum provenance. |
| Express build and standard suite | Build passed. 227 passed, zero failed and eight opt-in cases skipped. The first sandboxed suite hit loopback bind restrictions. The permitted rerun passed. |
| Guarded faculty test | One passed against disposable socket-only MySQL and warmed authenticated FastAPI, including multi-photo inference/history, committed SOS, authority and assignment flows. All 36 existing migrations applied. |
| Dashboard | Admin and Rescue TypeScript checks passed. 44 Admin tests and 3 Rescue tests passed. |
| Q-learning comparison | 440 deterministic fixed-graph route cases, with 404 RL results of equal or lower rounded distance than A* and 36 disconnected cases. Returned routes followed open edges. Separate forced failure test exercised A* fallback. |
| SRS and Git | Definition and acceptance ID sets match at 226 each. No duplicates or removed IDs. `git diff --check` passed. |

## Remaining implementation and acceptance

- **Model 1** needs approved representative field evaluation, contextual duplicate/evidence coverage and a production promotion decision. Current inference is local-demo gated.
- **Model 2** needs an Express join against reviewed current report revisions, measured and historical inputs and an authorized alert-candidate-to-recipient integration. The provider adapters passed fixture tests. Live credentials or service-use configuration, provider permission and actual observation evidence remain pending.
- **Model 3** needs authoritative current location, capability, capacity, availability and route data from rescue teams. Persist versioned reassessment and recommendation history inside the existing model/incident boundary, and exercise coordinator and assigned team access under actual operational grants. The standalone preview exercises eligibility but makes no assignment.
- **Model 4** needs approved graph and road, traffic, weather and vehicle constraints, representative held-out scenarios, an operational safety evaluation and approval before recommendations can reach live operations. The existing five-node toy comparison is simulation evidence.
- **Physical acceptance** requires supported devices, staging channel credentials, verified notification delivery and human acknowledgement under the existing evidence rules. This task used host tests and loopback fixtures.

**Git** `feature/phase-1` remained at `5798435`. The index was empty before and after the work. The pre-existing modified, deleted and untracked work remains in the working tree. No commits, pushes or merges were made. iOS source was outside this task.
