# Task 21 · Field validation and operational acceptance

## Checkout audit and execution plan

The checkout is `feature/phase-1` at `5798435aa7be59b344c3d8e1666d6ff5977291a2`. The index was empty on entry. The working tree held 93 modified tracked entries, seven deleted entries and 41 untracked entries. The SRS was read in full before the audit. Revision 1.4 is the approved baseline. Revision 1.6 is the owner-directed four-model proposal pending formal approval.

The platform has a Flutter citizen client, separate Admin and Rescue dashboards, Express, a 37-migration Prisma/MySQL chain and private FastAPI endpoints. Device communications and offline recovery reuse the existing queues and notification infrastructure. Task 20 verified a local connected exercise and restored its disposable database. Operational acceptance requires independent evidence beyond that exercise.

| Order | Existing implementation and evidence | Gap and Task 21 action |
|---|---|---|
| 1 · Model 4 | Synthetic five-node dashboard route exercise, tabular Q-learning v2, and separately labeled A*. The Task 20 stress test matched 39 connected cases with nine disconnected cases. No route-policy checkpoint is stored. | The existing fit-and-rollout benchmark learns on the route being evaluated. Audit exact-cost selection and distinguish cold fitting from frozen inference. Test unseen starts and changed conditions without updating a frozen table. |
| 2 · Model 1 | Saved TF–IDF/logistic-regression text artifact, pinned CLIP, v3 fusion, immutable evidence and review. The Task 20 paired synthetic recall was 1/6. | No approved representative corpus. Add a local evaluator that rejects overlapping event groups and exact evidence across splits. Keep artifacts and deployment policy unchanged pending field evidence. |
| 3 · Models 2 and 3 | Task 20 exercised reviewed evidence admission, attributed forecast fixtures, independent publication, SOS outage and retry, and scoped readback. | Verify the current fixture paths. Live publisher delegation, measured weather, validated readiness and routing authority remain open. |
| 4 · Android | Firebase package is built into the Android client. Task 20 verified a signed debug APK and host tests. | Audit local project/package consistency without exposing identifiers, run guarded rotation/revocation and retry checks, and distinguish host tests from physical receipt evidence. |
| 5 · Integration and release evidence | Existing guarded scenario, readiness checker and restore procedure. | Repeat independent regressions, run the local integration and restore, then update readiness and traceability. |

## Model 4 · TESTED in simulation

The learner uses a Q-table keyed by current node and next node for a fixed destination and graph. An action is an adjacent open edge. The reward subtracts edge cost and adds 20 at the goal. The learner uses 1,500 episodes, at most 20 steps per episode, learning rate 0.3, discount 0.95 and decaying epsilon with a 0.05 floor. The dashboard exercise fits this table on request before greedy rollout. No persistent trained routing checkpoint is shipped. The separate allocation demo is outside the route exercise.

`pipeline.py` now exposes fitting and rollout separately for evaluation. `evaluate_routes_task21.py` fits dry tables on four starting locations for each of three fixed seeds, freezes them, and evaluates separate validation and test starting locations without updates. The same physical synthetic graph and destination are shared across partitions. Unseen start locations can have appeared as intermediate states during training. Validation and test evaluate distinct road-condition scenarios. The experiment does not establish transfer to new graphs, destinations or field roads.

| Evaluation partition | Equal A* cost | RL higher cost | Fallback after no RL path | Both unavailable |
|---|---:|---:|---:|---:|
| Validation, north crossing closed | 4 | 0 | 2 | 0 |
| Test, dry unseen starts | 12 | 0 | 0 | 0 |
| Test, vehicle restriction | 6 | 0 | 6 | 0 |
| Test, changed rain cost | 9 | 3 | 0 | 0 |
| Test, disconnected crossing | 3 | 0 | 0 | 9 |

Zero cases beat A* on the stated deterministic objective. No returned route used a forbidden edge. Medians on this host were 23.69 ms fit, 0.0057 ms frozen rollout, and 0.0846 ms A* search. These are local function timings. Cost units are synthetic. In the test partition, 30 of 48 matched, three were higher cost, six needed A* fallback and nine were mutually unavailable. The original Task 20 cold-fit stress suite reproduced 39 equal-cost and nine unavailable cases. A separate audit of all 64 masks and ordered endpoints in the five-node fixture found 700 connected cases and zero rounded comparisons concealing a higher RL cost.

A* minimizes the same known, nonnegative costs in these scenarios. More episodes cannot create a lower feasible cost. A frozen table is fast on this single-goal graph, but feedback about changed costs and newly relevant paths is absent at rollout. The finite training horizon and the goal bonus can both influence what is learned. The changed-conditions results justify retaining the conventional fallback and keeping frozen rollout research offline. The assigned Rescue exercise retains its existing version and explicit RL, A* and unavailable states.

## Model 1 · TESTED on synthetic evidence, field promotion BLOCKED

The saved text artifact is the existing character TF–IDF and logistic-regression pipeline. Its CSV has 431 unique rows, 341 likely genuine and 90 suspicious, drawn from repeated synthetic English templates. Training balances classification weights. Inference reuses that same fitted preprocessing plus outer whitespace stripping. The text model abstains below 0.70. Pinned CLIP processes custody derivatives with quality checks and a 0.40 prompt-score cutoff. Exact-photo replay and conditional weather corroboration retain their previous handling. Neither the text scores nor visual scores establish authenticity.

The Task 20 paired regression repeated at 1/6 Correct recall, 0/8 false positives, 5/6 false negatives and 6/14 exact composite outcomes. Text-only had 3/6 recall and three false positives. CLIP matched 4/13 synthetic images. The controlled v3 rule still resolves 3/3 of the targeted positive cases. The paired evidence supports retaining the existing advisory as a local baseline. It gives no basis for threshold tuning or field promotion.

`evaluate_ground_task21.py` accepts a local, adjudicated manifest. It rejects event, contributor and source group collisions and exact normalized text or exact photo bytes crossing train/validation/test boundaries. It also rejects test text present in the saved training CSV. Only the test partition is evaluated. Output records artifact digests, policy, per-class metrics and selective binary Brier with score coverage. Duplicate indicators can be supplied with adjudicated records and are applied by the existing Express decision function. The manifest smoke run had one synthetic uncertain test case. The CLI requires independent review even for a manifest declared as field data. Near-duplicate identification and independent labelling remain data preparation tasks.

Baseline text artifact SHA-256 `92c51a48f211cc20e8bd51c8177d5b919332b423ec35679cde53a28480661c45`. The pinned CLIP digest is `a63082132ba4f97a80bea76823f544493bffa8082296d62d71581a4feff1576f`. No new Model 1 weights or candidate policy were promoted. An approved representative corpus, event-grouped release split, calibration protocol and owner approval are required before comparing operational candidates.

## Models 2 and 3 · TESTED in the connected fixture

- **Model 2.** The warmed FastAPI scenario admitted actual saved-text/CLIP results for a generated scene alongside controlled inference outputs. The persisted model snapshot contained accepted reviewed evidence. The test exercised attribution, duplicate and stale exclusion, approved geofenced publication, failed service retry and superseded notices. Python fixtures covered UTC alignment, units, conflict, retrieval freshness and unavailable estimates. Two forecast adapters remain available for a separately approved provider preview. Credentials and publisher authorization were unavailable for live acceptance.
- **Model 3.** The existing staff-attributed readiness snapshot is the input source. In the guarded exercise, fixture team and A* inputs represented availability, capability, jurisdiction, freshness and route feasibility. The test exercised durable SOS persistence and nearby/authority notifications before AI, a model outage and retry, priority reasons and recommendation history, then separate authority assignment and scoped readback. Device contact and dispatch authority were outside this fixture.

## Android and Firebase

The local Android app's Gradle application ID matched a Firebase Android client in its local configuration. The check emitted no project secrets. The existing sender uses Google application-default credentials and the existing token-encryption environment setting. No staging send identity or physical Android device was available. No real sends were attempted.

The guarded push test uses a fake Firebase sender and the existing registration, token protection and rotation paths. It distinguishes queued work, provider-reported acceptance, authenticated device-reported receipt and human acknowledgement. Host Flutter tests cover transport callbacks, nearby notification navigation and offline recovery without conferring foreground/background field acceptance. iOS source and configuration are outside Task 21.

## Requirement coverage

| Implementation and test evidence | Exact SRS IDs |
|---|---|
| Frozen learning/rollout separation, matched A* comparison, closure masks, invalid and stale exercise handling | FR-AI-RL-01, FR-AI-RL-02, FR-AI-RL-03, FR-AI-RL-04, NFR-AI-02, NFR-AI-03, NFR-AI-06 |
| Model 1 baseline and field-manifest split checks, unchanged review boundary | FR-AI-RV-01, FR-AI-RV-02, FR-OBS-04, NFR-AI-01, NFR-AI-03, NFR-AI-05, NFR-AI-06 |
| Measured/forecast attribution boundary, reviewed area evidence and fixture publication | FR-AI-WI-01, FR-AI-WI-02, FR-INT-09, FR-NOTIF-01, NFR-DATA-01, NFR-NOTIF-01 |
| Independent SOS delivery, advisory authority, team scope and responder visibility | FR-AI-RP-01, FR-AI-RP-02, FR-AI-RP-03, FR-AI-RP-04, FR-SOS-02, FR-SOS-03, FR-SOS-06, FR-RES-03, FR-DASH-03, NFR-AI-02 |
| Android binding lifecycle, separate receipts, host offline recovery and signed build | FR-CIT-08, FR-SOS-03, FR-NOTIF-01, FR-COM-05, NFR-SEC-04, NFR-NOTIF-01, NFR-USE-02 |
| Local migration, restore, readiness and connected API regression | FR-API-03, FR-API-04, FR-INTG-02, NFR-DATA-03 |

## Operational blockers and next actions

Phase 5 remains **BLOCKED** for operational acceptance. Priorities are an approved, representative labelled corpus for Model 1 and a locked real-road evaluation for Model 4. Establish rights-cleared provider and road inputs and validate an authoritative team roster and staffed dispatch/override process. Separately obtain an authorized Firebase staging sender and supported Android device, then record real receipt, acknowledgement, foreground/background behavior and offline replay. Formal SRS and model-promotion decisions remain separate owner actions.

## Executed tests and regression comparison

| Test | Task 21 result | Comparison |
|---|---|---|
| Express build and standard suite | Build passed. 227 passed, nine opt-in skips and zero failures. | Same as Task 20. |
| Dashboard | 45 distinct tests passed in the root suite, including four Rescue tests. All four passed again in the isolated Rescue run. Both TypeScript checks passed. | Task 20's reported 48 added an isolated four-test Rescue run to an earlier root run that already included three of those tests. The comparable Task 20 total is 45 distinct tests. |
| Flutter | 140 passed, one opt-in skip and zero failures. Analyzer found no issues. | Same as Task 20. |
| Python and model evaluation | 16 unit tests passed. Paired, cold-fit, frozen-policy and offline manifest checks ran. | Three new tests cover frozen rollout, split grouping/saved-corpus overlap, and byte-identical photos across partitions. |
| Warmed Phase 5 integration | One passed over loopback Express, private FastAPI and disposable MySQL. | The workflow exercised real local saved-artifact inference for one generated scene, controlled Model 1 outputs for other eligible cases, weather/FCM fixtures and existing Rescue readback. Physical Flutter-to-backend acceptance remains pending. |
| Guarded Android push integration | One passed on a separate fresh socket-only schema. | Covers token registration/replay, rotation and revocation, duplicate-token protection, logout, bounded retry, and provider, device and human evidence as separate simulated stages. |
| Migration and restore | Fresh migrations passed. Restore from a corrected copy passed readiness. The source and restore matched 37 migrations, one incident, eight ground photographs, four area assessments, 42 communications, two triage runs and 12 triggers. Photo and assessment payload digests matched. | The MySQL 8.4 backup required the same four trigger terminator corrections recorded in Task 20. |
| Android | Signed ARM64 debug APK built with JDK 17 and verified with APK Signature Scheme v2. SHA-256 `2248d066c5717835a70e3588256a61106d2e7907799be11aa8d0ea890418d05c`. Zero attached ADB devices. | APK hash matches Task 20. |

## Git and documentation

No SRS wording changed. Git remains on `feature/phase-1` at `5798435`, with an empty index. The working tree has 93 modified tracked entries, seven pre-existing deletions and 44 untracked entries. No commit, push or merge was performed.

Updated the model inventory, architecture, implementation progress, demo progress, demo runbook, phase backlog and project progress. Added this report. Code changes are limited to the existing route learner/evaluation split, offline evaluation scripts and their tests.
