#!/usr/bin/env bash
# Run from backend/ with dependencies installed. Uses a new socket-only MySQL database.
set -euo pipefail
umask 077
fixture="$(mktemp -d /tmp/resq-faculty.XXXXXXXX)"
model_pid=
cleanup() {
  if [ -n "$model_pid" ]; then kill "$model_pid" 2>/dev/null || true; wait "$model_pid" 2>/dev/null || true; fi
  mysqladmin --no-defaults --socket="$fixture/mysql.sock" -uroot shutdown >/dev/null 2>&1 || true
  if [ ! -S "$fixture/mysql.sock" ] && [ ! -e "$fixture/mysql.pid" ]; then rm -r -- "$fixture"; fi
}
trap cleanup EXIT
mkdir "$fixture/data"
if ! mysqld --no-defaults --initialize-insecure --datadir="$fixture/data" >"$fixture/init.log" 2>&1; then
  tail -25 "$fixture/init.log"
  exit 1
fi
if ! mysqld --no-defaults --daemonize --datadir="$fixture/data" --socket="$fixture/mysql.sock" --pid-file="$fixture/mysql.pid" --log-error="$fixture/mysql.log" --skip-networking --mysqlx=OFF; then
  tail -25 "$fixture/mysql.log"
  exit 1
fi
mysql --no-defaults --socket="$fixture/mysql.sock" -uroot -e 'CREATE DATABASE resq_faculty_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
export NODE_ENV=test RESQ_LOCAL_DEMO=true DOTENV_CONFIG_PATH=/dev/null
export DATABASE_URL="mysql://root@localhost/resq_faculty_demo?socket=$fixture/mysql.sock"
./node_modules/.bin/prisma migrate deploy
export RESQ_DEMO_PASSWORD_FILE="$fixture/accounts.json"
python3 - "$RESQ_DEMO_PASSWORD_FILE" <<'PY'
import json
import secrets
import sys
from pathlib import Path

Path(sys.argv[1]).write_text(json.dumps({
    role: secrets.token_hex(24)
    for role in ("citizen", "helper", "admin", "reviewer", "rescue", "reserve", "operator")
}))
PY
node --import tsx scripts/demo-seed.ts
port="$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')"
export RESQ_ASSIGNED_ROUTING_ORIGIN="http://127.0.0.1:$port"
export RESQ_AI_ORIGIN="$RESQ_ASSIGNED_ROUTING_ORIGIN"
export RESQ_AI_SHARED_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
export ROUTING_APPROVED_GRAPH_FILE="$fixture/graph.json"
export ROUTING_CONDITION_SNAPSHOT_FILE="$fixture/snapshot.json"
export ROUTING_FROZEN_POLICY_FILE="$fixture/policy.json"
export RESQ_ASSIGNED_ROUTING_EXERCISE_RL=true
unset RESQ_MODEL4_FIELD_APPROVAL
export RESQ_ASSIGNED_ROUTING_GRAPH_SHA256="$(
  cd ../resq_ai_demo
  python3 -B - <<'PY'
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from test_road_routing import fixture
from road_routing import ROUTE_POLICY_VERSION

graph, snapshot, digest = fixture(datetime.now(timezone.utc))
Path(os.environ["ROUTING_APPROVED_GRAPH_FILE"]).write_text(graph.model_dump_json())
Path(os.environ["ROUTING_CONDITION_SNAPSHOT_FILE"]).write_text(snapshot.model_dump_json())
Path(os.environ["ROUTING_FROZEN_POLICY_FILE"]).write_text(json.dumps({
    "graphSha256": digest, "modelVersion": ROUTE_POLICY_VERSION, "version": "synthetic-fixture-policy",
    "destination": "d", "actions": [{"start": "a", "end": "b", "value": 3}, {"start": "b", "end": "d", "value": 4}]
}))
print(digest)
PY
)"
(cd ../resq_ai_demo && exec python3 -B -m uvicorn private_api:app --host 127.0.0.1 --port "$port" --no-access-log) >"$fixture/model.log" 2>&1 &
model_pid=$!
for _ in {1..20}; do
  if [ "$(curl --noproxy '*' -s -o /dev/null -w '%{http_code}' "$RESQ_ASSIGNED_ROUTING_ORIGIN/v1/health")" = 401 ]; then
    RUN_ASSIGNED_ROUTING_MYSQL=true node --import tsx --test tests/integration/assigned-routing.mysql.test.ts
    exit
  fi
  sleep 1
done
tail -25 "$fixture/model.log"
exit 1
