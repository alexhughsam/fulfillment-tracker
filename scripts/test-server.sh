#!/usr/bin/env bash
# Playwright webServer entrypoint: fresh test DB + fresh audio dir, migrate,
# then serve the REAL production build (run `pnpm build` first).
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=/usr/lib/postgresql/16/bin

runpg() {
	if [ "$(id -u)" = "0" ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi
}

scripts/dev-db.sh start >/dev/null 2>&1 || true
runpg "$PGBIN/psql -h 127.0.0.1 -p 5433 -U ft -d postgres -c \"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='ft_test' AND pid <> pg_backend_pid()\"" >/dev/null
runpg "$PGBIN/psql -h 127.0.0.1 -p 5433 -U ft -d postgres -c 'DROP DATABASE IF EXISTS ft_test'" >/dev/null
runpg "$PGBIN/createdb -h 127.0.0.1 -p 5433 -U ft ft_test" >/dev/null

export DATABASE_URL=postgres://ft@127.0.0.1:5433/ft_test
pnpm db:migrate >/dev/null

rm -rf .testdata
export DATA_DIR=.testdata SESSION_SECRET=test-secret APP_PASSWORD=test-pass \
	INSECURE_COOKIES=1 PORT=3199
exec node build
