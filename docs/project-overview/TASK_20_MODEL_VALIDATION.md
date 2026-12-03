# Task 20 · Four-model validation and operational readiness

## Scope and disposition

Phase 5 remains open. The owner-directed four-model architecture is documented in proposed SRS revision 1.6. Revision 1.4 remains the previously approved baseline. Task 20 did not edit the SRS or replace the trained artifacts. All evaluation data, incident submissions, candidate team records and weather observations in this task were synthetic.

## Model 1 diagnosis and intervention

- The character TF–IDF and logistic-regression pipeline trains on templated English text. The saved CSV contains 431 distinct descriptions, with 341 `likely_genuine` and 90 `suspicious`. The generator starts with equal draws, but repeated suspicious phrases collapse during deduplication. Balanced loss weights address frequency, while the original stratified random split can share phrase templates across train and test. The classifier has two trained classes. Uncertain results are an abstention below the existing 0.70 score threshold. The weights have no field calibration.
- Training and inference use the same fitted character n-gram pipeline. Inference strips outer whitespace before scoring. The visual path verifies the pinned CLIP snapshot, sanitizes custody derivatives, limits decoded size, checks image quality, then ranks fixed prompts. Its 0.40 cutoff applies to prompt scores, which do not establish authenticity or capture context. The 14 benchmark texts had zero exact normalized matches in the training CSV. On the ten unambiguous paired cases the binary text Brier diagnostic was 0.0476. The small synthetic set and its separate abstention cases cannot establish calibration.
- The Task 19 paired benchmark shows weaknesses in both text and visual inputs. Only 3 of 6 expected Correct descriptions passed the text decision and CLIP matched 4 of 13 diagrams. The final fusion rule then accepted one of the six. Missing, negated, disjoint and mixed evidence remains an explicit review case. Suspicious text alone yields no Fake decision or penalty.
- The isolated diagnostic found a reproducible case in which one photo directly corroborated flooding while the report also described heavy rain, or vice versa. The previous equality rule held the entire report. The v3 policy returns `PARTIALLY_CORROBORATED` only for this specific rain/flood subset and only when each supplied image is usable, all visual conditions are literally claimed, and the text is unqualified. Ground text must independently meet its existing confidence decision. The unmatched claim retains its missing photo attribution. Model 2 receives only exact text/image intersections after independent review. The original report, prior assessments and review boundaries remain in custody.
- The JSON contract adds the new consistency enum value. The worker records `ground-advisory-v3`. Current v2 and v3 reviewed results remain readable by the connected area workflow. The legacy prototype uses location/time and text similarity to suggest possible duplicates. The connected worker checks exact original-photo hashes. Nearby, current coordinates and independently verified evidence are checked during Model 2 admission. These signals cannot authenticate an image or establish contributor intent.

| Evaluation of Correct | Before | After |
|---|---|---|
| Model 1 saved text artifact, same 14 cases | 3 FP, 3 FN, precision 0.50, recall 0.50, F1 0.50 | Same artifact and result |
| CLIP categories, same generated images | 4/13 exact | 4/13 exact |
| Paired composite, same 14 cases | 6/14 overall, 0 FP, 5 FN, precision 1.00, recall 0.167, F1 0.286 | Same result. 0/8 false-positive rate and 5/6 false-negative rate |
| Controlled fusion cases with fixed upstream outputs | 6/8 exact, 0 FP, 2 FN, Correct recall 1/3, F1 0.50 | 8/8 exact, 0 FP, 0 FN, Correct recall 3/3, F1 1.00 |

Composite confusion on the paired set was Correct → 1 Correct and 5 Uncertain, Fake → 1 Fake and 3 Uncertain, and Uncertain → 4 Uncertain. Class precision was 1.00 for Correct and Fake and 0.333 for Uncertain. The corresponding recalls were 0.167, 0.25 and 1.00. CLIP matched all four fire diagrams, categorized four rain diagrams as drainage overflow, and categorized one waterlogging diagram as heavy rain and four as unclear. The [reproducible evaluator](../../resq_ai_demo/evaluate_ground_task20.py) emits full per-class precision, recall, F1, FP/FN rates and confusion matrices for text, image and composite outputs. The controlled comparison isolates a rule change. Its outcomes provide no estimate of field recall.

**Next validation gate.** Obtain licensed, independently adjudicated paired evidence that samples supported hazards, benign scenes, reported ambiguity, poor images, languages, geographies, duplicate submissions and both positive and negative results. Group splits by event, contributor, collection source and duplicate cluster. Use separate training, validation and locked test data. Apply predeclared error limits, uncertainty calibration, subgroup checks and independent release review. No representative corpus or approval was available in this task.

## Models 2–4 and exact traceability

| Workstream | Change and validation | Requirement IDs |
|---|---|---|
| Model 1 admission and authority | Ground review uses the original intake, preserved custody and versioned worker. Two evaluations distinguish component behavior from joint performance. Simulated repeat, uncertain and stale input remain out of Model 2. | FR-AI-RV-01, FR-AI-RV-02, FR-OBS-04, NFR-AI-01, NFR-AI-03, NFR-AI-05, NFR-AI-06 |
| Model 2 weather provenance and notification | Forecast aggregation rejects stale or future retrieval timestamps even when the forecast hour appears current. Existing provider adapters align time, units and location. Partial data retains limited evidence and conflicts stay explicit. A superseded publication stops fan-out and pending push retries. Previously recorded receipts remain attributable. Scoped synthetic and unknown states retain their existing gates. | FR-AI-WI-01, FR-AI-WI-02, FR-INT-09, FR-NOTIF-01, NFR-DATA-01, NFR-NOTIF-01 |
| Model 3 SOS and assigned recommendation | Retain candidate reasons and project only the assigned team's fresh simulated recommendation. Recheck active assignment, incident/team jurisdiction, current readiness and route validity. Preserve prior advisory and retry history. Citizen intake, nearby help and authority escalation proceed independently of model inference and human dispatch is distinct. | FR-AI-RP-01, FR-AI-RP-02, FR-AI-RP-03, FR-AI-RP-04, FR-SOS-02, FR-SOS-03, FR-SOS-06, FR-RES-03, FR-DASH-03, NFR-AI-02 |
| Model 4 rollout and comparison | The rollout now uses graph size as its upper bound, and repeated nodes still terminate the rollout. A new synthetic comparison uses the same closure masks, route costs and endpoints for both planners, and tests a taller-vehicle restriction, rain costs, reopened links, disconnected routes and multiple seeds. | FR-AI-RL-01, FR-AI-RL-02, FR-AI-RL-03, FR-AI-RL-04, NFR-AI-02, NFR-AI-06 |
| Release and evidence | Guarded migrations, restore and readiness are confined to fresh socket-only fixtures. Regression suites and Android build evidence remain separate from device or provider acceptance. | FR-API-03, FR-API-04, FR-INTG-02, NFR-DATA-03, NFR-USE-02 |

### Model 4 stress check

The 48-case run used a 7×6 graph, four scenario families, four endpoint pairs per family and three fixed seeds. Synthetic dry edges cost one time unit and slow edges cost four. A tall-vehicle restriction masks the low bridge. The new policy matched A* for 39 cases and both returned unavailable for nine. The v1 limit caused nine unnecessary A* fallbacks and matched A* in 30 cases. The v2 rollout removed those fallbacks in this stress set. No returned path crossed a blocked edge. Neither policy produced a lower cost than A*. All 16 endpoint/scenario combinations had stable availability and cost outcomes across seeds, while four chose different equal-cost paths. The observed host medians were about 0.065 ms for A* and 16.75 ms for learning plus rollout. These measurements describe the local simulation, with no field travel-time calibration or evidence of an operational advantage. Route exercise responses distinguish RL, conventional fallback and no route.

## Operational readiness

| Gate | Remaining work |
|---|---|
| Implementation | Operational validation of the Model 1 intake decision and Model 2 data/publisher integration. Model 3 requires authoritative readiness data, approved routing provenance, and staffed override and reassessment procedures. Model 4 stays in assignment-scoped simulation pending route and safety promotion. |
| Automated acceptance | Add predeclared, rights-cleared field benchmark scenarios and verify browser/device behavior under the actual staging identity. Current end-to-end coverage exercises HTTP contracts with fixture clients and model dependencies where indicated. |
| External credentials and datasets | Approved provider identity and terms, measured and historical observations, representative Model 1 corpus, validated operational team snapshots, and an approved mapped road and constraints dataset. |
| Live providers | Forecast normalization and denial states were exercised through fixtures. Live forecast, official publication and live FCM delivery remain separate checks. |
| Physical Android | Verify real foreground and background delivery, location eligibility, tap, connectivity recovery and human acknowledgements on supported devices. |
| Authorization | Formal SRS 1.6 approval and the independent model, data, geographic, official warning, dispatch and route promotion gates remain open. |

## Executed checks

| Check | Result |
|---|---|
| Express build and standard tests | Build passed. 227 passed, 9 opt-in skips, zero failures. |
| Admin and Rescue Dashboard | TypeScript checks passed. 44 Admin tests and 4 Rescue tests passed. The dedicated Rescue test verified assigned recommendation and the A* fallback label. |
| Flutter host | Analyzer found no issues. 140 passed, one opt-in skip, zero failures. The first parallel run exhausted disk space. The serial rerun passed. |
| Python | 13 functional tests passed. The paired, controlled fusion and route evaluations ran with the saved artifacts. |
| Warmed guarded MySQL and FastAPI | One passed with all 37 migrations applied. A locally generated fire scene went through actual saved text and CLIP inference, evidence custody, scoped review, Model 2 admission and authorized area notification. Five other admitted reports used controlled Model 1 outputs. The same run exercised a controlled transient push provider and cancellation, nearby help and authority escalation before inference, SOS retry and Rescue readback, and assigned route exercise closure, stale and invalid outcomes. Flutter and browser components were separately tested on the host. |
| Disposable MySQL restore | Restored readiness passed. Source and restore matched 37 migration records, 1 incident, 8 ground photos, 4 area assessments, 42 communication events, 2 triage runs and 12 triggers. Photo ciphertext and assessment payload digests matched. MySQL 8.4 rejected four dumped trigger terminators. A separate copy normalized the four terminal semicolons before restore. The original backup was preserved. |
| Android | ARM64 debug APK built with JDK 17 after the JDK 26 Android image-transform failure. APK Signature Scheme v2 verified. SHA-256 `2248d066c5717835a70e3588256a61106d2e7907799be11aa8d0ea890418d05c`. ADB listed zero attached devices. |
| Git | `git diff --check` passed. Branch `feature/phase-1`, HEAD `5798435`. The index is empty. The working tree contains 93 modified tracked entries, 7 pre-existing deleted entries and 41 untracked entries. No commit, push or merge was made. |
