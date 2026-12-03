# Task 19 · Four-model integration

Date 2 December 2026. The owner-directed four-model architecture remains in proposed revision 1.6. Revision 1.4 is the previously approved baseline. This task implements the connected rehearsal and leaves the SRS wording and requirement IDs intact.

## Deliverables and traceability

| Scope and exact requirement IDs | Implementation and verification |
|---|---|
| **Model 1 → Model 2** · FR-AI-RV-01, FR-AI-RV-02, FR-OBS-04, FR-AI-WI-01, NFR-AI-01 | `groundAssessment.service.ts` and `ground_evidence.py` produce the v2 advisory and preserve the established evidence history. `areaIntelligence.service.ts` joins current Model 1, current evidence submission and attributable Admin review against a verified incident. It excludes missing, stale, fake, uncertain, duplicate and out-of-area evidence, caps query coverage and preserves model/artifact provenance. The guarded test uses real citizen intake, persistence, evidence readback and review with a controlled Model 1 result. It checks selective admission, concurrent replay and retry after service failure. The separate warmed regression exercises saved model and CLIP inference. |
| **Model 2 assessment and alert authorization** · FR-AI-WI-01, FR-AI-WI-02, FR-INT-09, FR-NOTIF-01, NFR-DATA-01, NFR-NOTIF-01 | The private API and `weather_sources.py` reuse forecast normalization and conflict handling. A fenced MySQL record binds forecast provenance, reviewed observations, validity and result. Existing Admin alert history and citizen audience infrastructure publish a synthetic inbox exercise only after independent authorization. Guarded coverage includes expiry on evidence change, denial to the wrong actor, geofenced recipients, no push jobs for the simulated alert, and the Flutter-compatible feed with demo attribution. |
| **Model 3** · FR-AI-RP-01, FR-AI-RP-02, FR-AI-RP-03, FR-AI-RP-04, FR-SOS-02, FR-SOS-03, FR-SOS-06, FR-RES-03, FR-DASH-03, NFR-AI-02 | Existing `EmergencyTriage` preserves initial and latest urgency. The existing rescue team identity supplies scoped, staff-attributed readiness, with current workload and approved A* feasibility checks. The asynchronous worker records retries, reasons and versioned candidate/route evidence in `EmergencyTriageRun`. The guarded test confirms nearby and authority notices before inference, model outage and retry, controlled A* candidate input, denial of unassigned access and separate human assignment. The assigned rescue list reads the resulting advisory priority. |
| **Model 4** · FR-AI-RL-01, FR-AI-RL-02, FR-AI-RL-03, FR-AI-RL-04, NFR-AI-02, NFR-AI-06 | The assigned-responder route exercise validates live assignment access, simulation timestamps, returned endpoints and closures. Q-learning and conventional A* share the same synthetic cost and restriction inputs. The Rescue Team Dashboard labels the result and method. Guarded coverage checks valid, disconnected, stale and invalid routes and rejects the unassigned responder. Python covers explicit fallback when the learner fails. |

The [architecture and API contracts](../architecture/FOUR_MODEL_AI_ARCHITECTURE.md#task-19-connected-rehearsal-contracts) document request fields, scopes and migration ordering. The [model inventory](../architecture/FOUR_MODEL_AI_INVENTORY.md#task-19-additions) records source and evaluation changes. Existing Flutter alert and inbox contracts serve the connected flow. No separate queue, wallet or notification infrastructure was added.

### Database and release

Additive migration `9zzz_phase5_assessments` creates three tables and preserves the existing 36-migration chain. The readiness probe checks the migration checksum and key columns. Switch on the staff exercise flags after migrating. Fresh migration and seeded upgrade rehearsals ran on socket-only disposable MySQL. The upgrade retained the fixture's seven accounts and two teams. No production database was changed.

## Executed checks

| Check | Result |
|---|---|
| Express TypeScript build and standard suite | Build passed. 227 passed, nine opt-in skips, zero failures. |
| New connected integration | One guarded MySQL/Express/FastAPI test passed with all 37 migrations. Covers all five flows in the task, including matching using a controlled A* contract and Model 1 using a controlled inference result. |
| Admin and Rescue dashboards | TypeScript checks passed. 44 Admin tests and three Rescue tests passed. |
| Flutter | 140 passed, one opt-in skip, zero failures. |
| Python functional tests | 11 passed, zero failures. |
| Existing warmed faculty regression | One passed. Uses actual saved-model and CLIP inference on the upgraded database. |
| Repository | `git diff --check` passed. Branch `feature/phase-1`, HEAD `5798435`, empty index. Prior working-tree changes were preserved. |

## Model evaluation evidence

**Model 1, FR-AI-RV-01/02 and NFR-AI-03/05/06.** The versioned benchmark used 14 manually annotated synthetic text/scene pairs. It scored the saved text model, pinned CLIP and actual Express composition separately. A baseline ambiguity failure led to the v2 qualifier fix. The final benchmark reran the same cases after that fix, so the following figures are regression measurements. True positive means the benchmark expected Correct. Unknown and benign negative cases were included.

| Output | Exact matches | Correct FP / FN | Correct precision / recall / F1 | Uncertain |
|---|---:|---:|---:|---:|
| Text artifact | 8/14 | 3 / 3 | 0.50 / 0.50 / 0.50 | 4/14 |
| Express composite v2 | 6/14 | 0 / 5 | 1.00 / 0.167 / 0.286 | 12/14 |

CLIP matched 4 of 13 generated images. All four fire diagrams matched. The rain scenes were confused with drainage overflow. Four waterlogging drawings yielded unclear and one yielded heavy rain. The composite abstained on five of six expected Correct cases. These results support further data collection and evaluation. A representative field corpus, disjoint promotion set, multilingual evidence and subgroup performance remain unresolved.

**Model 4, FR-AI-RL-01–04 and NFR-AI-06.** Policy `tabular-q-route-v1` matched A* cost on 51 of 72 synthetic scenario/seed cases. Both returned unavailable in the 21 disconnected cases. All returned paths used open edges. Families included street grids, a single bridge closure, all bridges closed, rain-weighted cost, reopened crossings with traffic cost and a disconnected station. Separate component and route-contract checks exercised forced A* fallback, stale evidence and invalid input. The policy trains within each synthetic scenario, and results measure same-scenario performance rather than generalization to a new real network.

## Phase exit

**Phase 5 remains open.** Production Model 1 admission needs a rights-cleared field corpus and an independent promotion evaluation. Model 2 still needs measured and historical provider data, approved service identity and terms, geographic validation and live publication authority. Model 3 needs validated operational team data, staffed override and reassessment procedures, approved road evidence and real-world fairness/accuracy evaluation. Model 4 needs an approved graph and representative operational constraints, an independent safety review and owner authorization. Physical-device and live provider results remain pending.
