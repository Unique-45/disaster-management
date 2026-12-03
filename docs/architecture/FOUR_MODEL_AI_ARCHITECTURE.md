# Four primary AI models

The owner authorized this architecture on 2 December 2026. SRS revision 1.6 records the decision and remains pending formal baseline approval. The previous SRS gave Model 2 to rescue matching, while the prototype used the same name for area risk. Individual triage had a separate contract, and reinforcement learning had a simulation workstream. Model 2 now owns weather/disaster intelligence. Model 3 combines individual SOS priority and team matching. Model 4 owns RL rescue routing. Model 1 retains multimodal assessment with explicit advisory outcomes and verified aggregation admission.

Supporting components include deterministic analytics, cross-model contract integration, conventional A*, text and visual classifiers, and allocation research. See the [source and artifact inventory](FOUR_MODEL_AI_INVENTORY.md).

```mermaid
flowchart TD
    Flutter --> Express
    Express --> Ground[Ground report and evidence revision in MySQL]
    Ground --> M1[Model 1 advisory assessment]
    M1 --> Admin[Scoped independent Admin review]
    Admin --> Accepted[Accepted and deduplicated revisions]
    Providers[Attributed weather providers] --> M2[Model 2 area intelligence]
    Accepted --> M2
    M2 --> Publish[Authorized alert publication]
    Publish --> Notice[Existing scoped user notification services]
    Express --> SOS[Committed SOS and eligible outbox work]
    SOS --> Nearby[Immediate nearby help path]
    SOS --> Escalation[Independent authority escalation]
    SOS --> M3[Model 3 async priority and matching]
    M3 --> Authority[Scoped Operator assignment decision]
    M3 --> Rescue[Separate Rescue Team Dashboard]
    Authority --> Rescue
    Authority --> M4[Model 4 RL route recommendation]
    M4 --> RouteReview[Validated recommendation or conventional fallback]
    RouteReview --> Rescue
```

All data and state transitions cross Express. Ground reports use the existing evidence custody, fenced worker and review ledger. SOS creates the incident and eligible work in one transaction. Nearby delivery and triage run independently. Model 3 recommendations for candidate teams stay with scoped coordinators. The Rescue Team Dashboard reads assigned incidents only. Delivery evidence separately records enqueue, transport and acknowledgement. Model 4’s dashboard edge is a target gated by promotion. Express uses its approved conventional routing boundary while the policy is in simulation.

## Model API contracts

| Model | Private demo contract | Target Express contract and validation |
|---|---|---|
| 1 | POST /v1/ground-assessment accepts description and ordered photo slots `{position, sha256, jpeg}`. Returns revision-matched text, image and combined observations, consistency, advisory state, limitations and artifact metadata. POST /v1/validation is the synthetic text exercise. | Bind assessment to committed evidence revision and support geographic/time/metadata and duplicate evidence. Express retains legacy text labels and adds a versioned composite advisory. It requires usable photographs and concordant text/image evidence for Correct, or a suspicious text signal and inconsistent evidence for Fake. Ambiguity, unavailable photos and duplicate signals yield Uncertain. Keep duplicate signals separate. A reviewed accepted current revision is the input to verified aggregation. |
| 2 | POST /weather-intel accepts a synthetic area center, as-of time, evidence kind, normalized source and reviewed-report fixtures, and radius. Returns estimate or unavailable, source evidence, counts and a draft. Authenticated POST /v1/weather-preview accepts latitude and longitude. It obtains matching forecast-hour data from Open-Meteo and MET Norway when the operator configures `RESQ_WEATHER_PREVIEW_USER_AGENT`. The response has forecast attribution and no publication action. | Express supplies authorized normalized and versioned observation inputs with source ID, location, valid time, measured/forecast/estimated kind, units and freshness, plus reviewed current report IDs and attribution. Return availability, coverage, disagreements and estimate uncertainty, and draft scope/validity. Express validates actor, audience and authenticity before publication. |
| 3 | POST /sos-model-preview accepts a synthetic committed incident ID, incident time, initial priority, category, location, jurisdiction and team evidence with route feasibility and expiry context. It returns advisory priority with eligible ranked candidates or reason unavailable. POST /triage accepts category, details and affected count. POST /match accepts category, severity, affected count, competing count, location and candidates. POST /v1/priority is the synthetic artifact exercise. | History binds assessment to a persisted incident and input version. Submit eligible candidates with verified availability, jurisdiction, specialization, capacity and route provenance. Return initial/advisory priority, reasons, uncertainty and candidate recommendations. Preserve authorized override and assigned-team access. |
| 4 | POST /route-rl accepts graph node names and blocked edge pairs. Returns experimental RL path or null, conventional baseline, chosen method and reason. | Bind assessment to operation, graph/closure versions, endpoints and supported weather, traffic and vehicle constraints. Return policy/config identity, input provenance, reasoning, method, availability and route output. Refresh on invalidation, and serve only approved outcomes to scoped responders. |

Versioned private compatibility calls authenticate via the existing loopback bearer key. Express validates the schema and matches evidence slots to the request. The standalone prototype is suitable for isolated synthetic testing. Python has no database or operational send credentials. The provider preview aligns Open-Meteo’s preceding-hour precipitation with MET Norway’s next-hour period, converts wind to km/h and distinguishes forecasts from measured observations. Two services can have overlapping model lineage, so agreement does not establish independent corroboration. [Open-Meteo forecast contract](https://open-meteo.com/en/docs) · [MET Norway forecast contract](https://docs.api.met.no/doc/ForecastJSON)

## Requirement traceability

Statuses below describe Task 18 implementation scope. The SRS §15.2 contains the full acceptance oracles.

| Exact ID | Change and acceptance | Implementation and evidence |
|---|---|---|
| FR-AI-RV-01 | Three advisory outcomes and independent duplicate detection. Only distinct accepted reports reach Model 2. Preserve history and authorized review with no automatic penalty. | Partial. Python text/prototype and Express custody. Composite advisory, photo evidence and aggregation filtering are covered by component tests and the authenticated private contract check. |
| FR-AI-RP-01 | Async persisted SOS under established urgency bands. Inference delay or failure leaves nearby and escalation independent and retains initial urgency. | Partial. `incident.service.ts`, `emergencyTriage.service.ts`, `pipeline.triage`. Existing backend triage and guarded SOS tests. |
| FR-AI-RP-04 | Model 3 combines priority and eligible matching. Test exclusions, history, assigned readback and human authority. | Partial. `app.match`, existing Express team/triage endpoints and Rescue Team Dashboard. Combined SOS fixture tests reject duplicates, stale teams, wrong jurisdiction, unsuitable specialization and missing feasible routes. Assigned-dashboard readback continues through the existing backend. |
| FR-AI-RL-01 | Required RL model with controlled state, transitions, reward and constrained actions. Reproduce with fixed seeds and invalid inputs. | Simulation partial. `pipeline.learn_route`, smoke suite. |
| FR-AI-RL-03 | Failure, method segregation, provenance, recalculation and simulation isolation. | Partial. `pipeline.route_rl`, A* comparator, prototype closure/no-route checks. Operational policy verification is pending. |
| FR-AI-RL-04 | Routing-specific repeatable evaluation under matched constraints. Record adverse outcomes. | Partial. `pipeline.learn_route` and A* comparison. Representative held-out environment and operational evidence pending. |
| NFR-AI-06 | Independent reproducible task-specific evaluations for four models. Preserve classifier metrics and synthetic labeling. | Partial. `train.py` and prototype smoke suite. Approved evaluation corpora and thresholds pending. |
| FR-AI-WI-01 | Multiple sources and accepted reports with normalization, conflict, provenance and unavailable states. | New, partial. `pipeline.weather_intel`, existing Express provider contracts, synthetic fusion/failure checks. Live verified aggregation pending. |
| FR-AI-WI-02 | Authorized publication and truthful targeted delivery via existing system. | New, partial. Python drafts and existing Express channels. Full approval/audience integration pending. |

## Model 4 simulation

Each run fixes the five-node graph, goal and closure mask. The state is the current node, conditioned on that graph, goal and mask. An action moves along an open adjacent edge. Transitions are deterministic. Reward is negative edge distance in kilometers plus a terminal reward of 20 on arrival. This balances exploration cost against reaching the goal in the toy environment. The discounted arrival bonus can favor fewer edges and makes A* cost comparison necessary. Training uses 1,500 seeded epsilon-greedy episodes of at most 20 transitions with learning rate 0.3 and discount 0.95. The greedy rollout rejects loops. Each changed closure set trains and evaluates a fresh policy. The conventional path is separately labeled and only used when available.

A fixed-graph matrix checked all 20 ordered unequal endpoints with all zero-, one- and two-edge closure combinations. Of 440 scenarios, 404 chose RL with rounded distance no greater than A*, and 36 returned no open route. Each returned path used only permitted edges. This test is limited to the graph used for training. It establishes neither generalization nor an operational performance gain. A forced learner failure tests A* fallback separately.

## Verification and promotion

Use fixtures for replay and outage boundaries, evidence revision integrity, source failure/conflicts/age, candidate authorization, and route validity under closures. Evaluate on versioned held-out datasets or scenarios before seeking operational promotion. Compare Model 4 to A* under identical constraints with feasibility, cost, constraint violation and failure rates. Keep real provider, deployment and physical-device evidence in separate acceptance records. Approved operational data and graph, measured source evidence, notification authorization, current team constraints and physical delivery evidence remain open.

## Task 19 connected rehearsal contracts

| Contract | Caller, input and result | Evidence and safety boundary |
|---|---|---|
| `POST /api/v1/emergency-intelligence/:id/area-assessments` | Demo Admin provides a UUID `requestKey` for an existing verified, geo-located incident. Returns a durable assessment ID, processing state, mode, validity, estimate and provider attribution when present. | Replays return the same record. A concurrent caller may see `PROCESSING`. The original caller can reclaim an abandoned 30-second lease with the same key. A completed `RETRYABLE` attempt stays in history, and a new request key retries the review snapshot. Use `RESQ_PHASE5_AREA=true` in local demo. |
| `POST /v1/area-assessment` | Authenticated private FastAPI. Express sends area/time and eligible ground observation summaries, with provider selection controlled by server configuration. | Ground report originals remain in custody. Persist root, review revision, submission, run ID, model version/digest and observation timestamp. Admit only current independently verified Model 1 v2 Correct outputs with concordant evidence, a current location and no duplicate indicator. One observation per contributor, linked to the verified incident, inside 5 km and younger than two hours. Incomplete result sets fail closed. |
| `POST /api/v1/operations/disaster-alerts/area-candidates/:id` and existing alert `PATCH` | Demo Admin creates one draft from an eligible assessment. A different Admin from the assessor and draft author publishes the current draft revision. | Candidate requires five distinct contributors, two corroborating flood/rain reports and agreement between two synthetic provider fixtures. Recheck current evidence, incident location and expiry at drafting and publication. Existing alert history, proximity filter and citizen alert feed apply. Model-generated exercises create in-app notices only. Provider previews cannot produce a publishable draft. |
| `PUT /api/v1/rescue-teams/:id/readiness` | Admin or Operator with the existing team-jurisdiction `ASSIGN` grant records availability, capacity, supported incident categories and location. | Persist staff attribution and server receipt time. Existing active assignments reduce capacity. Recommendation eligibility requires an active team, same jurisdiction, supported category, readiness and incident location younger than 15 minutes, and an approved, fresh A* graph/closure response. Missing evidence can produce no candidate. |
| Private `POST /v1/sos-model-preview` and `GET /api/v1/emergency-intelligence/:id/triage-history` | Local `RESQ_PHASE5_MODEL3=true` enables asynchronous advisory inference. Coordinators with existing `ASSIGN` scope may read history. | Persist attempts, initial/advisory urgency, reasons and candidate readiness/route provenance. Retry twice after the initial failure and retain initial urgency during outage. Selected candidates have no assignment effect. Assigned responders keep the existing authorization-scoped urgency readback without candidate IDs. |
| `POST /api/v1/emergency-intelligence/:id/route-exercise` | Assigned responder sends synthetic `start`, `goal`, `blocked` edges and timezone-aware `evidenceAt`. Express supplies assessment time to private `POST /v1/route-exercise`. | Local demo only. Results must match requested endpoints and avoid blocked edges. More than 15 minutes old, future, invalid or disconnected scenarios yield no route. The Rescue Team Dashboard labels the result as a simulation, RL recommendation or A* fallback. Live routing retains existing controls. |

The connected area contract uses the existing Model 2 provider normalization. `RESQ_PHASE5_WEATHER_FIXTURE=true` selects two versioned synthetic providers inside FastAPI. Without fixtures, an authorized preview identity can enable the public forecast adapters. Preview output remains attributed as forecast and confined to the staff exercise. A measured or historical production feed and authorization to publish real model-derived warnings remain outstanding.

### Persistence and rollout

`9zzz_phase5_assessments` adds `AreaIntelligenceAssessment`, `RescueTeamReadiness` and `EmergencyTriageRun`. Existing incident, evidence, alert, assignment, wallet and notification records retain their workflows. The migration adds three tables and foreign keys, with no destructive operations or backfill. The checksummed migration must precede application traffic. The prior readiness probe rejects migration histories it does not recognize, so coordinate the application and schema rollout. For a rollout issue, disable the exercise flags and deploy a compatible forward fix. A database rollback requires the approved pre-deployment backup and migration recovery process. Model 1 v1 classifications are retained for audit. Refresh the assessment before admitting a historical report into the v2 flow.

See the [Task 19 report](../project-overview/TASK_19_PHASE5_INTEGRATION.md) for acceptance evidence and requirement mapping.

## Task 20 validation contracts

- Model 1 adds `PARTIALLY_CORROBORATED` to the private assessment consistency enum. `ground-advisory-v3` permits an exact visual subset only for an unqualified heavy-rain/flooding pair. Current reviewed v2 and v3 results can supply Model 2. Only observations with matching photo slots enter fusion. Confidence cutoffs, stored originals and independent review remain in force.
- Model 2's `simulated-weather-fusion-v3` rejects stale or future retrieval timestamps. The communications worker verifies that a pending publication remains the current alert revision before adding inbox entries or retrying a push. The model-derived simulation still creates inbox entries only.
- The existing scoped incident-intelligence response includes `assignedRecommendation` for the assigned responder's own team when its reasoning, readiness snapshot and routing validity are current. The projection contains mode, estimate, assessment time, validity and reasons. Candidate sets stay with coordinators.
- Model 4 returns `tabular-q-route-v2`. The rollout is bounded by the number of graph nodes and stops on a repeat. The API accepts the documented v1 response during service rollout and continues to label RL, A* and unavailable results separately.

See the [Task 20 validation report](../project-overview/TASK_20_MODEL_VALIDATION.md) for field limits and exact requirement coverage.

## Task 21 evaluation boundary

The existing dashboard route simulation fits on request. The offline frozen-policy evaluator calls the same fitting and rollout primitives and masks newly closed roads without updating learned values. Separate validation and test starts and conditions reveal fallback and higher-cost cases. Its results grant no dispatch authority. The private route and weather contracts retain their current activation gates.

The Model 1 manifest evaluator runs offline against the existing artifacts. Score and provenance remain advisory, including for inputs declared as field evidence. The paired benchmark and controlled fusion comparison remain separate from a field promotion decision. See the [Task 21 field validation report](../project-overview/TASK_21_FIELD_VALIDATION.md).
