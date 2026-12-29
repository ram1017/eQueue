-- Deletes everything seed.sql made and everything the load test created with it (bookings, Notify me rows).
-- Sessions go with their users (ON DELETE CASCADE).
\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE load_users ON COMMIT DROP AS SELECT id FROM users WHERE email LIKE 'load-%@load.invalid';
CREATE TEMP TABLE load_events ON COMMIT DROP AS SELECT id FROM events WHERE host_id IN (SELECT id FROM load_users);
DELETE FROM bookings WHERE event_id IN (SELECT id FROM load_events) OR user_id IN (SELECT id FROM load_users);
DELETE FROM event_notify WHERE event_id IN (SELECT id FROM load_events) OR user_id IN (SELECT id FROM load_users);
DELETE FROM events WHERE id IN (SELECT id FROM load_events);
DELETE FROM users WHERE id IN (SELECT id FROM load_users);
COMMIT;
