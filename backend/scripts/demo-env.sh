#!/usr/bin/env bash
# Run once to provision a new isolated demo using the local MySQL binaries.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
demo_root="$(mktemp -d /tmp/resq-faculty.XXXXXXXX)"
mkdir "$demo_root/data"
mysql_bin="$(command -v mysql)"
mysqld_bin="$(command -v mysqld)"
"$mysqld_bin" --no-defaults --initialize-insecure --datadir="$demo_root/data" >"$demo_root/init.log" 2>&1 || {
  printf 'MySQL initialization failed. See %s/init.log\n' "$demo_root" >&2
  exit 1
}
"$mysqld_bin" --no-defaults --daemonize --datadir="$demo_root/data" \
  --socket="$demo_root/mysql.sock" --pid-file="$demo_root/mysql.pid" \
  --log-error="$demo_root/server.log" --skip-networking --mysqlx=OFF
if [ "$("$mysql_bin" --no-defaults --socket="$demo_root/mysql.sock" -uroot -Nse 'SELECT @@skip_networking')" != 1 ]; then
  printf 'Refusing to use a MySQL instance with networking enabled.\n' >&2
  exit 1
fi
"$mysql_bin" --no-defaults --socket="$demo_root/mysql.sock" -uroot \
  -e 'CREATE DATABASE resq_faculty_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
export DATABASE_URL="mysql://root@localhost/resq_faculty_demo?socket=$demo_root/mysql.sock"
export JWT_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')"
export RESQ_LOCAL_DEMO=true
export RESQ_DEMO_PASSWORD_FILE="$demo_root/accounts.json"
export NODE_ENV=development
export A4_PUBLIC_REGISTRATION_ENABLED=false
export PORT=3030
node -e 'const {randomBytes} = require("node:crypto"); const keys = ["citizen", "helper", "admin", "reviewer", "operator", "rescue", "reserve"]; process.stdout.write(JSON.stringify(Object.fromEntries(keys.map(key => [key, randomBytes(18).toString("base64url")])), null, 2) + "\n");' > "$RESQ_DEMO_PASSWORD_FILE"
{
  node -e 'process.stdout.write("export RESQ_EXERCISE_DOCUMENT_KEY=" + require("node:crypto").randomBytes(32).toString("hex") + "\n")'
  printf "export DATABASE_URL='%s'\n" "$DATABASE_URL"
  printf "export JWT_SECRET='%s'\n" "$JWT_SECRET"
  printf "export RESQ_DEMO_PASSWORD_FILE='%s'\n" "$RESQ_DEMO_PASSWORD_FILE"
  printf 'export RESQ_LOCAL_DEMO=true NODE_ENV=development A4_PUBLIC_REGISTRATION_ENABLED=false PORT=3030\n'
} > "$demo_root/demo.env"
npm run prisma:generate
npm run prisma:deploy
node --import tsx scripts/demo-seed.ts
printf 'Demo environment: %s/demo.env\nDemo passwords: %s/accounts.json\n' "$demo_root" "$demo_root"
