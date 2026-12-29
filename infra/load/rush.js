// k6 load test: a crowd joins one event at once, some keep their tracker open, and the host serves the line.
// Run through ./run.sh (it seeds the people, runs this in the grafana/k6 Docker image, and cleans up).
import http from 'k6/http';
import crypto from 'k6/crypto';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const API = __ENV.API_URL || 'http://localhost:4000';
const SECRET = __ENV.SECRET;
const CODE = __ENV.CODE;
const PEOPLE = Number(__ENV.PEOPLE || 10000);
/** Seconds the whole crowd takes to join. 10,000 in 60 s is about 170 joins a second. */
const RUSH_SEC = Number(__ENV.RUSH_SEC || 60);
/** Every Nth person keeps the live tracker open for WATCH_SEC (the rest close the app after joining). */
const WATCH_EVERY = Number(__ENV.WATCH_EVERY || 5);
const WATCH_SEC = Number(__ENV.WATCH_SEC || 30);
/** The host presses Next this often; each press sends one live update to every open tracker. */
const NEXT_EVERY_SEC = Number(__ENV.NEXT_EVERY_SEC || 2);

const joinsAccepted = new Counter('joins_accepted');
const joinsRefused = new Counter('joins_refused');
const trackersHeld = new Counter('trackers_held');
const trackersFailed = new Counter('trackers_failed');

/** Same token seed.sql made for this person: base64url(sha256('secret:who')). */
const cookieOf = (who) => `sid=${crypto.sha256(`${SECRET}:${who}`, 'base64rawurl')}`;
/** Each person on their own phone (their own IP), as on mobile data. The API trusts one proxy hop. */
const ipOf = (i) => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;

export const options = {
  scenarios: {
    rush: {
      executor: 'constant-arrival-rate',
      exec: 'join',
      rate: Math.ceil(PEOPLE / RUSH_SEC),
      timeUnit: '1s',
      duration: `${RUSH_SEC}s`,
      // Every 5th person holds a VU for WATCH_SEC: start enough up front that k6 never drops a join for lack of one.
      preAllocatedVUs: 1500,
      maxVUs: 4000,
    },
    host: {
      executor: 'per-vu-iterations',
      exec: 'serve',
      vus: 1,
      iterations: 1,
      startTime: '5s',
      maxDuration: `${RUSH_SEC + WATCH_SEC + 30}s`,
    },
  },
  thresholds: {
    'http_req_failed{name:join}': ['rate<0.01'],
    'http_req_duration{name:join}': ['p(95)<500', 'p(99)<1500'],
    'http_req_duration{name:next}': ['p(95)<500'],
    trackers_failed: ['count<1'],
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  if (!SECRET || !CODE) throw new Error('Run through ./run.sh: SECRET and CODE are missing');
  const res = http.get(`${API}/events/by-code/${CODE}`, { headers: { cookie: cookieOf('host') } });
  if (res.status !== 200) throw new Error(`Event ${CODE} not found (${res.status}): did seed.sql run?`);
  return { eventId: res.json('id') };
}

export function join() {
  const i = exec.scenario.iterationInTest + 1;
  if (i > PEOPLE) return;
  const headers = { cookie: cookieOf(i), 'content-type': 'application/json', 'x-forwarded-for': ipOf(i) };
  const res = http.post(`${API}/events/by-code/${CODE}/bookings`, JSON.stringify({ partySize: i % 4 === 0 ? 2 : 1 }), {
    headers,
    tags: { name: 'join' },
  });
  if (!check(res, { 'join accepted (201)': (r) => r.status === 201 })) {
    joinsRefused.add(1);
    return;
  }
  joinsAccepted.add(1);
  if (i % WATCH_EVERY !== 0) return;

  // The tracker: an SSE stream that stays open. k6 cannot read a stream as it arrives, so it is held until the
  // timeout; a timeout (error 1050) means it stayed open the whole time, which is what we want.
  const live = http.get(`${API}/bookings/${res.json('id')}/live`, {
    headers,
    timeout: `${WATCH_SEC}s`,
    tags: { name: 'tracker' },
    responseCallback: http.expectedStatuses(200),
  });
  if (live.error_code === 1050 || live.status === 200) trackersHeld.add(1);
  else trackersFailed.add(1);
}

export function serve(data) {
  const headers = { cookie: cookieOf('host'), 'content-type': 'application/json' };
  const start = http.post(`${API}/events/${data.eventId}/start`, null, { headers, tags: { name: 'start' } });
  check(start, { 'start (200)': (r) => r.status === 200 });
  const end = Date.now() + (RUSH_SEC + WATCH_SEC) * 1000;
  while (Date.now() < end) {
    const res = http.post(`${API}/events/${data.eventId}/next`, null, { headers, tags: { name: 'next' } });
    check(res, { 'next (200)': (r) => r.status === 200 });
    sleep(NEXT_EVERY_SEC);
  }
}
