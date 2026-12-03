#!/usr/bin/env bash
# Reuse the guarded local demo provisioner. Each invocation gets a new socket-only database.
set -euo pipefail
export DOTENV_CONFIG_PATH=/dev/null
log="$(mktemp)"
trap 'rm -f -- "$log"' EXIT
bash scripts/demo-env.sh >"$log" 2>&1 || { cat "$log"; exit 1; }
environment="$(sed -n 's/^Demo environment: //p' "$log")"
[[ "$environment" =~ ^/tmp/resq-faculty\.[a-zA-Z0-9]+/demo\.env$ ]]
fixture="${environment%/demo.env}"
cleanup() {
  mysqladmin --no-defaults --socket="$fixture/mysql.sock" -uroot shutdown >/dev/null 2>&1 || true
  if [ ! -S "$fixture/mysql.sock" ] && [ ! -e "$fixture/mysql.pid" ]; then rm -r -- "$fixture"; fi
  rm -f -- "$log"
}
trap cleanup EXIT
cat "$log"
source "$environment"
export NODE_ENV=test GROUND_REPORTS_ENABLED=true COMMUNICATION_ENABLED=true
export RUN_COMMUNITY_WALLET_TEST=true RUN_GROUND_REWARD_EXERCISE=true
node --import tsx --test "${1:-tests/integration/community-wallet.mysql.test.ts}"
