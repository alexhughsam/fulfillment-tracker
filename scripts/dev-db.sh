#!/usr/bin/env bash
# Local Postgres 16 cluster for dev/verification. Usage:
#   scripts/dev-db.sh start|stop|status
# Cluster lives in .pgdata (gitignored), listens on 127.0.0.1:5433,
# database "ft", user "ft". Postgres refuses to run as root, so when invoked
# as root every server command is run as the "postgres" system user.
set -euo pipefail
PGBIN=/usr/lib/postgresql/16/bin
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/.pgdata"

run() {
	if [ "$(id -u)" = "0" ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi
}

case "${1:-start}" in
	start)
		if [ ! -d "$DIR" ]; then
			mkdir -p "$DIR"
			[ "$(id -u)" = "0" ] && chown postgres "$DIR"
			run "$PGBIN/initdb -D '$DIR' -U ft --auth=trust -E UTF8" >/dev/null
			run "echo \"port = 5433
listen_addresses = '127.0.0.1'
unix_socket_directories = '$DIR'\" >> '$DIR/postgresql.conf'"
		fi
		run "$PGBIN/pg_ctl -D '$DIR' -l '$DIR/log' start"
		run "$PGBIN/psql -h 127.0.0.1 -p 5433 -U ft -d postgres -tc \"SELECT 1 FROM pg_database WHERE datname='ft'\" | grep -q 1" ||
			run "$PGBIN/createdb -h 127.0.0.1 -p 5433 -U ft ft"
		echo "DATABASE_URL=postgres://ft@127.0.0.1:5433/ft"
		;;
	stop) run "$PGBIN/pg_ctl -D '$DIR' stop" ;;
	status) run "$PGBIN/pg_ctl -D '$DIR' status" ;;
	*) echo "usage: $0 start|stop|status"; exit 1 ;;
esac
