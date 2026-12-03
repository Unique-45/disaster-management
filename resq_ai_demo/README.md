# ResQ-Safe 360 AI demo

| Primary model | Isolated endpoint | Evidence boundary |
|---|---|---|
| 1 Disaster and Weather Report Verification | /ground | Synthetic text artifact, duplicate heuristics and optional photo analysis. Scores and photo classes are advisory. |
| 2 Actual Weather and Disaster Intelligence | /weather-intel | Normalized synthetic source and reviewed-report fixtures. Outputs carry simulated attribution and any alert is an exercise draft. |
| 3 SOS Priority and Rescue Team Matching | /sos-model-preview, /triage and /match | Demo urgency and authorized-scope team eligibility fixtures, with separate synthetic artifact scoring. |
| 4 Reinforcement Learning Route Optimization | /route-rl | Tabular Q-learning on the synthetic road graph, with a separately labeled A* comparator and fallback. |

`/validate` and `/risk` are legacy prototype endpoints. `/route` exposes the conventional A* comparison. `rl_demo.py` is a separate simulated allocation experiment.

## Run

Install the pinned dependencies in the local demo environment. The component tests load the saved artifacts and do not retrain them.

```sh
python3 -m pip install -r requirements.txt
python3 -B -m unittest -v test_all
python3 -B -m uvicorn pipeline:app --host 127.0.0.1 --port 8002
```

Run these commands from this directory. Use the isolated endpoint only with synthetic fixtures. `train.py` overwrites both CSVs and joblib artifacts. The demo launcher starts `private_api:app` on loopback with its configured bearer key and keeps the existing Express routes for synthetic text/priority and ordered ground evidence. `POST /v1/weather-preview` is private and disabled unless an operator supplies `RESQ_WEATHER_PREVIEW_USER_AGENT` with the project’s approved provider identity and contact details. See the architecture for the matching forecast hour and provider attribution.

## Optional image checks

Pillow, Transformers, PyTorch and Hugging Face Hub are optional dependencies. Point `RESQ_CLIP_DIR` at the local `openai/clip-vit-base-patch32` snapshot at revision `3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268`, or place it under `~/.cache/resq-safe/` using that revision as the directory name. The service verifies the pinned file hashes before classifying. Missing capability or unrecognized input remains visible in the photo results.

See the [architecture and contracts](../docs/architecture/FOUR_MODEL_AI_ARCHITECTURE.md) and [inventory](../docs/architecture/FOUR_MODEL_AI_INVENTORY.md) for the database, authorization and acceptance boundaries.
