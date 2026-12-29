#!/usr/bin/env bash
# The 10,000-person rush against the LOCAL stack (infra/docker-compose.yml + `pnpm dev`, or the built API and worker).
#   infra/load/run.sh            10,000 people in 60 s
#   PEOPLE=2000 infra/load/run.sh
# Options (environment): PEOPLE, RUSH_SEC, WATCH_EVERY, WATCH_SEC, NEXT_EVERY_SEC, API_URL, REDIS_DB, KEEP=1 (keep data).
set -euo pipefail
cd "$(dirname "$0")"
API_URL=${API_URL:-http://localhost:4000}
case "$API_URL" in
  http://localhost:*|http://127.0.0.1:*) ;;
  *) echo "Refusing: this script seeds the local database and only runs against localhost." >&2; exit 1 ;;
esac
PEOPLE=${PEOPLE:-10000}
PG=(docker exec -i infra-postgres-1 psql -U equeue -d equeue -v ON_ERROR_STOP=1 -q)
REDIS=(docker exec -i infra-redis-1 redis-cli -n "${REDIS_DB:-0}")
curl -sf "$API_URL/health" >/dev/null || { echo "The API is not answering at $API_URL/health." >&2; exit 1; }

./cleanup.sh >/dev/null
SECRET=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
CODE=LD$(LC_ALL=C tr -dc 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' < /dev/urandom | head -c 4 || true)
echo "Seeding $PEOPLE people and event $CODE..."
"${PG[@]}" -v users="$PEOPLE" -v secret="$SECRET" -v code="$CODE" < seed.sql
trap '[ "${KEEP:-}" = 1 ] || ./cleanup.sh' EXIT

mkdir -p out
# Bytes Redis sends to its clients (mostly the API's reads): the measured cost of reading the line.
redis_out() { "${REDIS[@]}" info stats | tr -d '\r' | awk -F: '/^total_net_output_bytes:/ {print $2}'; }
out_before=$(redis_out)
docker run --rm -i --network host \
  -e API_URL="$API_URL" -e SECRET="$SECRET" -e CODE="$CODE" -e PEOPLE="$PEOPLE" \
  -e RUSH_SEC -e WATCH_EVERY -e WATCH_SEC -e NEXT_EVERY_SEC \
  grafana/k6:1.4.2 run - < rush.js 2>&1 | grep --line-buffered -v 'error="request timeout"' | tee out/last-run.txt || true

out_after=$(redis_out)

# After the rush: how long the worker takes to save every booking, and whether Redis and Postgres agree.
echo "Waiting for the worker to save every booking (persist-booking queue empty)..."
started=$(date +%s)
attrs="Action=GetQueueAttributes&AttributeName.1=ApproximateNumberOfMessages&AttributeName.2=ApproximateNumberOfMessagesNotVisible"
for _ in $(seq 1 300); do
  left=$(curl -s "http://localhost:9324/000000000000/persist-booking?$attrs" | grep -o '<Value>[0-9]*</Value>' | tr -dc '0-9\n' | paste -sd+ | bc)
  [ "${left:-0}" = 0 ] && break
  sleep 1
done
event=$("${PG[@]}" -tA -c "select id from events where code = '$CODE'")
saved=$("${PG[@]}" -tA -c "select count(*) from bookings where event_id = '$event'")
{
  echo
  echo "Worker drained the queue in $(( $(date +%s) - started )) s after the rush."
  echo "Bookings saved in Postgres: $saved"
  echo "Still waiting in Redis:     $("${REDIS[@]}" zcard "queue:{$event}")"
  echo "Redis sent to clients:      $(( (out_after - out_before) / 1024 )) KB during the rush"
  echo "Dead-letter messages:       $(curl -s "http://localhost:9324/000000000000/persist-booking-dlq?$attrs" | grep -o '<Value>[0-9]*</Value>' | tr -dc '0-9\n' | paste -sd+ | bc)"
} | tee -a out/last-run.txt
