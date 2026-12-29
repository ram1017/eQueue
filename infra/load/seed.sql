-- Load-test data: one host with an open event, and :users signed-in visitors. Run through ./run.sh, never by hand
-- against a shared database. Everything made here has an email ending in @load.invalid, so cleanup.sql finds it.
--
-- No sign-in emails: each person gets a session directly. The session token of person i is
-- base64url(sha256(':secret:i')) (the host's is ':secret:host'), and the sessions table stores sha256 of the token,
-- exactly as @nestjs/authentication does. k6 computes the same token, so no token list is passed around.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO users (email, name, verified_at)
SELECT 'load-' || i || '@load.invalid', 'Load ' || i, now() FROM generate_series(1, :users) AS i;
INSERT INTO users (email, name, verified_at) VALUES ('load-host@load.invalid', 'Load host', now());

INSERT INTO events (host_id, code, name, place, starts_at, status, max_party_size, min_per_person)
SELECT id, :'code', 'Load test', 'Load hall', now() + interval '1 hour', 'open', 4, 2
FROM users WHERE email = 'load-host@load.invalid';

INSERT INTO sessions (id, user_id, created_at, expires_at, last_active_at)
SELECT rtrim(translate(encode(sha256(convert_to(token, 'UTF8')), 'base64'), '+/', '-_'), '='), id, now(), now() + interval '1 day', now()
FROM (
  SELECT id, rtrim(translate(encode(sha256(convert_to(:'secret' || ':' || substring(email FROM '^load-(.*)@'), 'UTF8')), 'base64'), '+/', '-_'), '=') AS token
  FROM users WHERE email LIKE 'load-%@load.invalid'
) AS people;

COMMIT;
SELECT count(*) AS people_with_sessions FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email LIKE 'load-%@load.invalid';
