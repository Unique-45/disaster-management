#!/usr/bin/env bash
# Run from the checkout with the environment produced by demo-env.sh.
set -euo pipefail
if [ "$#" -ne 1 ] || [[ ! "$1" =~ ^/tmp/resq-faculty\.[A-Za-z0-9]+/demo\.env$ ]]; then
  printf 'Usage: bash backend/scripts/demo-start.sh /tmp/resq-faculty.XXXXXXXX/demo.env\n' >&2
  exit 2
fi
source "$1"
demo_root="$(dirname "$1")"
expected_database="mysql://root@localhost/resq_faculty_demo?socket=$demo_root/mysql.sock"
database_identity="$(mysql --no-defaults --socket="$demo_root/mysql.sock" -uroot resq_faculty_demo \
  -Nse 'SELECT @@skip_networking, @@datadir')"
if [ "${DATABASE_URL:-}" != "$expected_database" ] ||
   { [ "$database_identity" != "$(printf '1\t%s/data/' "$demo_root")" ] &&
     [ "$database_identity" != "$(printf '1\t/private%s/data/' "$demo_root")" ]; }; then
  printf 'The private socket-only demo database is unavailable. Run demo-env.sh to create it.\n' >&2
  exit 1
fi
export NODE_ENV=development
offset=${RESQ_DEMO_PORT_OFFSET:-0}
if [[ ! "$offset" =~ ^(0|[1-9][0-9]{0,4})$ ]] || (( offset > 57534 )); then
  echo 'Choose a port offset from 0 through 57534.' >&2
  exit 2
fi
export PORT=$((3030 + offset)) RESQ_CITIZEN_PORT=$((3003 + offset))
admin_port=$((3001 + offset))
rescue_port=$((3002 + offset))
model_port=$((8001 + offset))
model_python="${RESQ_AI_PYTHON:-python3}"
model_enabled=false
ports=("$PORT" "$RESQ_CITIZEN_PORT" "$admin_port" "$rescue_port")
if "$model_python" -c 'from importlib.metadata import version; assert version("scikit-learn") == "1.7.2"; import fastapi, uvicorn, pandas, joblib' >/dev/null 2>&1; then
  ports+=("$model_port")
  model_enabled=true
else
  echo 'Compatible model environment unavailable. Emergency intake and human ground-report review remain available.' >&2
fi
python3 - "${ports[@]}" <<'PYPORT'
import socket, sys
for port in sys.argv[1:]:
    with socket.socket() as listener:
        try:
            listener.bind(("127.0.0.1", int(port)))
        except OSError as error:
            sys.exit(f"Demo port {port} unavailable ({error}). Use a separate build directory and RESQ_DEMO_PORT_OFFSET.")
PYPORT
export RESQ_LOCAL_DEMO=true A4_PUBLIC_REGISTRATION_ENABLED=true
# Use the live non-commercial forecast in the local demo unless explicitly disabled.
export FORECAST_PROVIDER="${FORECAST_PROVIDER-open-meteo}"
export A4_ABUSE_HMAC_KEY="$(node -e 'process.stdout.write(require("node:crypto").createHmac("sha256", process.env.JWT_SECRET).update("demo-registration").digest("hex"))')"
export RESQ_DEMO_MAIL_DIR="$demo_root/mail"
mkdir -m 700 -p "$RESQ_DEMO_MAIL_DIR"
export RESQ_BACKEND_ORIGIN=http://127.0.0.1:$PORT
unset NEXT_PUBLIC_API_BASE_URL
export COMMUNICATION_ENABLED=true RELIEF_EXERCISES_ENABLED=true MISSING_PERSON_EXERCISES_ENABLED=true AREA_EXERCISES_ENABLED=true GROUND_REPORTS_ENABLED=true NEARBY_INBOX_ENABLED=true EMERGENCY_TRIAGE_ENABLED=true
repo="$(cd "$(dirname "$0")/../.." && pwd)"
pids=()
finish() {
  if [ -z "${pids[0]:-}" ]; then return; fi
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
(
  cd "$repo/backend"
  npm run prisma:generate
  npm run prisma:deploy
  npm run build
)
(
  cd "$repo/dashboard"
  export NODE_ENV=production
  # The local smoke fixture uses the dashboard build's TypeScript checks.
  npm run build -- --no-lint
  npm run build:rescue -- --no-lint
)
(
  cd "$repo/mobile-app"
  flutter build web --no-web-resources-cdn --dart-define=RESQ_LOCAL_DEMO=true --dart-define=RESQ_GROUND_REPORTS=true --dart-define=RESQ_REGISTRATION=true --dart-define=BACKEND_URL="$RESQ_BACKEND_ORIGIN/api"
)
if [ "$model_enabled" = true ]; then
  source "$repo/backend/scripts/demo-model-env.sh" "$demo_root" "$model_port" "$model_python"
  (cd "$repo/resq_ai_demo" && exec "$model_python" -B -m uvicorn private_api:app --host 127.0.0.1 --port "$model_port" --no-access-log) & pids+=("$!")
  model_ready=false
  for attempt in {1..30}; do
    if [ "$(curl --max-time 2 -s -o /dev/null -w '%{http_code}' "$RESQ_AI_ORIGIN/v1/health")" = 401 ] &&
      node --input-type=module <<'JS'
const response = await fetch(process.env.RESQ_AI_ORIGIN + '/v1/health', {
  headers: { Authorization: 'Bearer ' + process.env.RESQ_AI_SHARED_KEY },
  signal: AbortSignal.timeout(2000)
});
const health = await response.json();
process.exit(response.ok && health.status === 'AVAILABLE' &&
  health.trainingData === 'SIMULATED' && health.models?.length === 2 ? 0 : 1);
JS
    then
      model_ready=true
      break
    fi
    sleep 1
  done
  if [ "$model_ready" != true ]; then
    echo 'Local model service failed its authenticated readiness check.' >&2
    exit 1
  fi
else
  unset RESQ_AI_ORIGIN
fi
(cd "$repo/backend" && exec node dist/server.js) & pids+=("$!")
(cd "$repo/dashboard" && export NODE_ENV=production && exec ./node_modules/.bin/next start -H 127.0.0.1 -p "$admin_port") & pids+=("$!")
(cd "$repo/dashboard" && export NODE_ENV=production && exec ./node_modules/.bin/next start rescue-dashboard -H 127.0.0.1 -p "$rescue_port") & pids+=("$!")
(cd "$repo/mobile-app" && exec python3 -m http.server "$RESQ_CITIZEN_PORT" --bind 127.0.0.1 --directory build/web) & pids+=("$!")
for url in $RESQ_BACKEND_ORIGIN/api/ready http://127.0.0.1:$admin_port/backend/api/ready http://127.0.0.1:$rescue_port/backend/api/ready http://127.0.0.1:$RESQ_CITIZEN_PORT/flutter_bootstrap.js; do
  ready=false
  for attempt in {1..15}; do
    if curl --max-time 2 -fsS "$url" >/dev/null 2>&1; then ready=true; break; fi
    sleep 1
  done
  if [ "$ready" != true ]; then
    printf 'Service did not become ready at %s. Check the startup output.\n' "$url" >&2
    exit 1
  fi
done
printf "Citizen (browser)  http://127.0.0.1:$RESQ_CITIZEN_PORT\nAdmin              http://127.0.0.1:$admin_port\nRescue Team        http://127.0.0.1:$rescue_port\nBackend readiness  http://127.0.0.1:$PORT/api/ready\n"
printf 'Use Ctrl-C to stop the application processes. The disposable MySQL instance remains available.\n'
# A foreground wait keeps terminal Ctrl-C connected to the local services.
wait
