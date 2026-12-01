# ResQ-Safe 360 model services

The connected local exercise runs `faculty_api:app` on loopback using the private bearer key supplied by the demo launcher. Express owns MySQL, evidence access, job claims and human review. The original standalone `app.py`, `pipeline.py`, training scripts and simulation remain available for experiments. Use the [platform runbook](../docs/project-overview/DEMO_RUNBOOK.md) for the connected exercise.

## Running Model 1 locally

Use Python 3.13 with `faculty-requirements.txt`. For visual inference the tested additional packages were torch 2.9.1, transformers 4.57.1 and Pillow 11.3.0. Supply that interpreter to the launcher with `RESQ_AI_PYTHON`. Keep heavy model files outside Git. From an environment with Hugging Face Hub, prefetch the exact public snapshot before starting the service. [Pinned CLIP repository](https://huggingface.co/openai/clip-vit-base-patch32/tree/3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268)

```sh
python3 -c "from huggingface_hub import snapshot_download; snapshot_download('openai/clip-vit-base-patch32', revision='3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268', allow_patterns=['*.json','merges.txt','pytorch_model.bin'])"
```

Inference loads locally. `RESQ_CLIP_DIR` can point to the pinned snapshot. Without an override, the loader checks the private user cache at `~/.cache/resq-safe/3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268`, then the pinned Hugging Face cache. The loader verifies the weights, tokenizer and processor/config files before first use. On this workstation the tested snapshot was installed in the private user cache. The CPU evaluation used `OMP_NUM_THREADS=2`. An unavailable decoder, classifier or service has an explicit failure path. The citizen receipt and independent Admin review remain available during an outage.

| Component | Version / SHA-256 | Data or scope |
|---|---|---|
| Report validation | demo-1 · `92c51a48f211cc20e8bd51c8177d5b919332b423ec35679cde53a28480661c45` | Saved text classifier trained on simulated reports |
| Incident priority | demo-1 · `258e3ee33ec2d78fc8166d56b9e08e772fd9754efeb6b280ba0460d12f419bb9` | Separate saved model trained on simulated priority data |
| CLIP ViT-B/32 | revision `3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268` · weights `a63082132ba4f97a80bea76823f544493bffa8082296d62d71581a4feff1576f` | Pretrained general-purpose image/text similarity, prompt set `ground-conditions-v1` |
| Assessment contract | `ground-model-1/v1` | Attributed English text mentions, per-derivative findings, consistency decision and limitations |

The private endpoint is `POST /v1/ground-assessment`. It calls the same saved validator as `/v1/validation` and the existing prototype's image classifier. Each photo supplies a position, SHA-256 and a sanitized JPEG or an unavailable slot. The internal request excludes coordinates, identities, EXIF and raw originals. Express validates the returned text and ordered digest/position list, records exact-file repeat indicators and binds the result to the committed submission. The TypeScript entry points in `ai.ts` now reuse the backend's authenticated adapter. Incident priority uses `/v1/priority`. Team matching, area-risk scoring, routing and RL have separate entry points. The legacy Python `/risk` endpoint returns `UNAVAILABLE` because its payload lacks independent review, geographic coverage and forecast validity. Use the existing Express area workbench for versioned synthetic assessment.

## Reproducing the evaluation

Run from this directory. `test_faculty.py` and `test_multimodal.py` exercise the real saved text artifacts, corrupt/missing images and comparison rules. `evaluate_saved.py` evaluates the saved models without retraining. `evaluate_ground.py` accepts these two public-domain reference images in order and checks each source digest before generating a fixed JPEG derivative. Captions are synthetic evaluation inputs. Neither the public images nor operational submissions are added to training data.

1. Download the original USGS San Diego flooded-road image. [Source and credit](https://www.usgs.gov/media/images/a-flooded-road-san-diego-ca) · [Original image](https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/thumbnails/image/san-diego-fashion-valley-road-01072016-flood.JPG)
2. Download the original USGS Blue Ridge Parkway landslide/road-damage image. [Source and credit](https://www.usgs.gov/media/images/road-damaged-landslide) · [Original image](https://d9-wret.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/images/20241104_NC_BlueRidge_LandslideDamage.jpg)
3. Use the private service key in the exercise environment for direct evaluation and run the following commands.

```sh
python3 -B -m unittest test_faculty test_multimodal
python3 -B evaluate_saved.py
OMP_NUM_THREADS=2 python3 -B evaluate_ground.py /path/to/flood.JPG /path/to/landslide.jpg
```

The pilot ranked waterlogging/flooding first at 0.7798 for the flood reference and landslide first at 0.9081 for the landslide reference. Changing the flood caption to fire produced INCONSISTENT. An unsupported telephone outage produced INSUFFICIENT_EVIDENCE and a negated flood caption required manual review. Visual scores are relative to nine competing prompts. They establish neither authenticity nor capture location, time or intent. The inherited 0.40 cutoff and simple English mention/quality rules lack operational calibration. The top result also omits co-occurring conditions, including road damage in the landslide scene.

Heavy rain, drainage overflow, storm/fallen-tree damage, fire and infrastructure damage lack independent category validation. Waterlogging versus urban flooding, fallen trees versus storm damage, and road versus bridge damage share prompts. The smallest justified extension is a rights-cleared, independently annotated multi-label evaluation set including negatives, mixed scenes, regional/language variation and degraded photos. Evaluate the current prompts against it before separating labels, calibrating thresholds or changing weights. The existing text holdout uses simulated data. Operational category accuracy and fraud detection remain unverified.
