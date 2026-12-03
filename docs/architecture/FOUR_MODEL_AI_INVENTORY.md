# Task 18 AI inventory

Inspected the working tree on 2 December 2026. Git HEAD was `5798435`. The directory below is the actual checkout, including unstaged and untracked work.

```text
resq_ai_demo/
  README.md
  requirements.txt
  ai.ts
  app.py
  pipeline.py
  train.py
  test_all.py
  rl_demo.py
  reports_simulated.csv
  priority_simulated.csv
  validator.joblib
  priority.joblib
  __pycache__/
    app.cpython-313.pyc
    pipeline.cpython-313.pyc
```

The working tree removed `faculty_api.py`, `multimodal.py`, `faculty-requirements.txt`, `evaluate_ground.py`, `evaluate_saved.py`, `test_faculty.py` and `test_multimodal.py`. Their Git versions document the existing Express protocol and past evidence. The adjacent `reinforcement-learning` directory contains only an empty `README (1).md`.

| Primary model | Algorithm and entry points | Inputs → outputs | Provenance and artifacts | Status at inspection |
|---|---|---|---|---|
| 1 Disaster and Weather Report Verification | `app.validate` /validate, `pipeline.ground` /ground. Character TF-IDF (3–5 grams) and logistic regression, text/location/time similarity, optional CLIP zero-shot photo scoring and perceptual hash. | Report ID, category, description, location and timestamp, optional single photo and recent signals → legacy label, confidence, indicators, observations, photo classification and consistency. | `train.py` generates template examples with seed 42. `reports_simulated.csv` contains 431 unique rows. `validator.joblib` is fitted. Optional CLIP weights are external. | Partial. Express uses revision-bound multi-photo contracts and a fenced MySQL worker. The updated Python demo initially supported only one photo and lacked the private adapter. Approved field evaluation and contextual false/duplicate error rates are pending. |
| 2 Actual Weather and Disaster Intelligence | `pipeline.weather_intel` /weather-intel, legacy `pipeline.risk` /risk. Deterministic freshness-weighted fusion, rules and report corroboration. | Area center, sources or weather fixture, report summaries and radius → estimated conditions, risk, reasoning and notification draft. | No trained artifact or historical evaluation dataset. Open-Meteo selected current fields and MET Norway forecast are external. No measured observation feed is integrated. | Partial. Hardcoded ages and mixed rainfall intervals need correction. Express weather/alerts and ground custody exist but the fusion and alert publication path are absent. |
| 3 SOS Priority and Rescue Team Matching | `pipeline.triage` /triage (rules) and `app.match` /match (random forest priority and deterministic ranking). | Emergency fields → advisory priority and reasons. Category, severity, affected count, competing demand, endpoints and candidates → score, priority and ranked candidates. | `priority_simulated.csv` contains 3,000 generated rows with noisy synthetic labels. `priority.joblib` is fitted. No approved team benchmark. | Partial. Express has independent SOS intake, nearby and triage workers. Rescue UI has initial/advisory urgency. Private sample priority uses the artifact. In-code ranking lacks jurisdiction, route feasibility and operational availability evidence. |
| 4 Reinforcement Learning Route Optimization | `pipeline.learn_route` and /route-rl. Seeded tabular Q-learning on the five-node synthetic demo graph. /route is the A* comparator. | Named start/end and blocked edges → route path/length and comparator or failure. | In-memory Q-table retrained on request. No route checkpoint, operational graph or external traffic/vehicle dataset. | Simulation partial. No operational Express or dashboard consumption. Standalone `rl_demo.py` is a separate allocation experiment and supplies no route policy. |

`app.py` owns the shared FastAPI app and initial artifact loading. `pipeline.py` registers the additional prototype routes. `ai.ts` is example caller code. The actual Express client is `backend/src/integrations/facultyModel.ts`. `test_all.py` is a prototype HTTP smoke script. `train.py` contains seeded splits, classification reports and confusion matrices and rewrites the datasets and artifacts when run. Dependencies include FastAPI, Uvicorn, scikit-learn, pandas, joblib, NumPy and HTTPX, with optional Pillow, Transformers, PyTorch and Hugging Face Hub. The bytecode files are generated cache files.

| Saved artifact | SHA-256 |
|---|---|
| validator.joblib | `92c51a48f211cc20e8bd51c8177d5b919332b423ec35679cde53a28480661c45` |
| priority.joblib | `258e3ee33ec2d78fc8166d56b9e08e772fd9754efeb6b280ba0460d12f419bb9` |


## Task 18 additions

- `private_api.py` restores the existing bearer-authenticated Express contract and adds a configuration-gated Model 2 forecast preview.
- `ground_evidence.py` reuses pinned image inference for ordered, integrity-checked evidence. Express adds a conservative composite advisory to the existing immutable ground-assessment record.
- `weather_sources.py` normalizes the same UTC forecast hour across Open-Meteo and MET Norway. Both are forecast sources. The authenticated preview has no report lookup, publication or recipient integration.
- `pipeline.py` now accepts explicit synthetic time-aligned fixtures, exposes combined SOS eligibility checks and versions RL policy, graph and fallback results. Dependencies are pinned to the existing saved-artifact runtime. The artifact checksums above were verified again after the change.

## Task 19 additions

- Model 1 qualifies additional uncertain language in `ground_evidence.py`. The existing Express worker versions the composite decision as `ground-advisory-v2`. `evaluate_ground_task19.py` scores the saved text artifact, pinned CLIP and the real Express composite function separately using generated diagrams and phrases.
- Model 2 exposes authenticated `/v1/area-assessment` and accepts only backend-selected reviewed observations in the connected exercise. `areaIntelligence.service.ts` persists evidence references, leased attempts and provider results. Existing alert, mobile feed and inbox paths handle authorized exercises.
- Model 3 uses the current staff-attributed readiness snapshot from the existing rescue team identity, scoped A* provenance and the authenticated advisory contract. The existing triage row supplies latest urgency and retains linked attempts.
- Model 4 reuses Q-learning and conventional A* across synthetic grids, river crossings, changed edge costs and closures. `evaluate_routes_task19.py` records versioned family and seed results. `/v1/route-exercise` is an assigned-incident dashboard simulation.

The saved text and priority joblib artifacts and training CSVs were preserved. The Task 19 evaluations generated no new checkpoint.

## Task 20 evaluation additions

- `evaluate_ground_task20.py` derives a per-class comparison from the saved text artifact, pinned CLIP and the existing Express decision code. It separates the prior paired synthetic set from controlled fusion cases. Text and priority checksums are unchanged.
- `evaluate_routes_task20.py` stresses the existing Model 4 policy with fixed synthetic restriction, reopening, rain-cost and endpoint families. The graph-size rollout fix is versioned as `tabular-q-route-v2`.
- `phase5-models.mysql.test.ts` adds optional warmed CLIP evidence through the connected path, warning supersession, retry cancellation and freshness-filtered assigned recommendation readback.

## Task 21 validation additions

- `evaluate_routes_task21.py` exercises the existing Q-learning update with frozen immutable tables and disjoint start groups. It records availability, cost and host timing alongside A*. No frozen checkpoint is shipped or activated in the dashboard.
- `evaluate_ground_task21.py` uses a local adjudicated manifest to check split isolation and report text, visual and composite metrics with artifact provenance. No representative corpus or altered trained artifact is supplied.

## Task 22 readiness boundaries

The offline Model 1 evaluator applies Unicode compatibility normalization and canonical group IDs during partition checks and records the manifest digest. It does not change runtime text/visual inference or artifact hashes. Model 2 staff UI now removes expired forecast values. Model 3 current advice requires the configured approved graph digest. Model 4 rejects contradictory and stale successful results at the Express boundary. The frozen comparison and existing fallback remain available. See the [Task 22 register](../project-overview/TASK_22_PHASE5_BLOCKER_REGISTER.md).
