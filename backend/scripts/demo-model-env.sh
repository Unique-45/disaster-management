#!/usr/bin/env bash
# Source after checking the socket-only demo database. Arguments are the demo
# directory, the loopback model port, and the compatible Python executable.
export RESQ_AI_ORIGIN="http://127.0.0.1:$2"
export RESQ_AI_SHARED_KEY="${RESQ_AI_SHARED_KEY:-$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')}"
export RESQ_LOCALIZED_WEATHER="${RESQ_LOCALIZED_WEATHER-true}"
export RESQ_WEATHER_PREVIEW_USER_AGENT="${RESQ_WEATHER_PREVIEW_USER_AGENT-ResQ-Safe-360-Local-Preview/1.0}"
export RESQ_PHASE5_MODEL3="${RESQ_PHASE5_MODEL3-true}"
export RESQ_PRELOAD_GROUND_MODEL="${RESQ_PRELOAD_GROUND_MODEL-true}"

# Framework Python on macOS may come without an installed CA bundle.
if [ -z "${SSL_CERT_FILE+x}" ] && [ -r /etc/ssl/cert.pem ] &&
   "$3" -c 'import ssl; p = ssl.get_default_verify_paths(); raise SystemExit(bool(p.cafile or p.capath))'; then
  export SSL_CERT_FILE=/etc/ssl/cert.pem
fi

if [ "${RESQ_DEMO_ROUTING_FIXTURE:-false}" = true ]; then
  if [ "${RESQ_LOCAL_DEMO:-false}" != true ] || [[ ! "$1" =~ ^/tmp/resq-faculty\.[A-Za-z0-9]+$ ]]; then
    echo 'Synthetic routing requires a guarded local demo directory.' >&2
    return 1
  fi
  export RESQ_ASSIGNED_ROUTING_ORIGIN="$RESQ_AI_ORIGIN"
  export RESQ_ASSIGNED_ROUTING_EXERCISE_RL=true
  unset RESQ_MODEL4_FIELD_APPROVAL
  demo_route_dir="$(mktemp -d "$1/route-exercise.XXXXXXXX")" || return 1
  export ROUTING_APPROVED_GRAPH_FILE="$demo_route_dir/graph.json"
  export ROUTING_CONDITION_SNAPSHOT_FILE="$demo_route_dir/snapshot.json"
  export ROUTING_FROZEN_POLICY_FILE="$demo_route_dir/policy.json"
  model_repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)" || return 1
  RESQ_ASSIGNED_ROUTING_GRAPH_SHA256="$(cd "$model_repo/resq_ai_demo" && "$3" -B - <<'PY'
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from road_routing import ROUTE_POLICY_VERSION
from test_road_routing import fixture

graph, snapshot, digest = fixture(datetime.now(timezone.utc))
Path(os.environ["ROUTING_APPROVED_GRAPH_FILE"]).write_text(graph.model_dump_json())
Path(os.environ["ROUTING_CONDITION_SNAPSHOT_FILE"]).write_text(snapshot.model_dump_json())
Path(os.environ["ROUTING_FROZEN_POLICY_FILE"]).write_text(json.dumps({
    "graphSha256": digest, "modelVersion": ROUTE_POLICY_VERSION,
    "version": "synthetic-fixture-policy", "destination": "d",
    "actions": [{"start": "a", "end": "b", "value": 3}, {"start": "b", "end": "d", "value": 4}],
}))
print(digest)
PY
  )" || return 1
  export RESQ_ASSIGNED_ROUTING_GRAPH_SHA256
  echo 'Assigned routing uses a synthetic exercise graph around 0°, 0°. The road snapshot expires after 20 minutes.' >&2
fi
