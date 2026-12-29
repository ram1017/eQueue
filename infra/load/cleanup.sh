#!/usr/bin/env bash
# Removes the load test's data from the local stack: Redis keys of its events and bookings, then its Postgres rows.
set -euo pipefail
cd "$(dirname "$0")"
PG=(docker exec -i infra-postgres-1 psql -U equeue -d equeue -v ON_ERROR_STOP=1 -q)
REDIS=(docker exec -i infra-redis-1 redis-cli -n "${REDIS_DB:-0}")

events=$("${PG[@]}" -tA -c "select e.id || ' ' || e.code from events e join users u on u.id = e.host_id where u.email like 'load-%@load.invalid'")
while read -r id code; do
  [ -n "${id:-}" ] || continue
  # Bookings: the saved ones, plus any still only in Redis.
  { "${PG[@]}" -tA -c "select id from bookings where event_id = '$id'"; "${REDIS[@]}" hvals "ub:{$id}"; } | sort -u | sed 's/^/booking:/' | xargs -r -n 500 "${REDIS[@]}" del >/dev/null
  "${REDIS[@]}" del "queue:{$id}" "seq:{$id}" "party:{$id}" "stats:{$id}" "called:{$id}" "gone:{$id}" "ub:{$id}" "event:$code" >/dev/null
done <<< "$events"
# Rate-limit counters of the made-up IPs (10.x.y.z), so a second run starts fresh.
"${REDIS[@]}" --scan --pattern 'rl:*:ip:10.*' | xargs -r -n 500 "${REDIS[@]}" del >/dev/null
"${PG[@]}" < cleanup.sql
echo "Load-test data removed."
