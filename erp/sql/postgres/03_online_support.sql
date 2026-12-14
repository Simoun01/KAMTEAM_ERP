-- ============================================================================
-- KAM TEAM ERP - PostgreSQL / Supabase
-- ONLINE SUPPORT: run once after 01_schema.sql and the 02_data parts. Safe to run again.
-- Lets the whole ERP (all departments, client and partner portals) run on Vercel with this database:
--   * schema kam        : small date / text functions used by shared/pg.php
--   * sessions_tb1      : who is signed in (Vercel keeps no files). Encrypted with APP_KEY.
--   * filedata_tb1      : the content of uploaded files and contract PDFs (files_tb1 keeps the details)
-- Both tables are locked like all the others: only the server can read them.
-- ============================================================================
BEGIN;

CREATE SCHEMA IF NOT EXISTS kam;

-- date + days stays a date; date and time stays a date and time
CREATE OR REPLACE FUNCTION kam.date_add(d date, i interval) RETURNS date LANGUAGE sql IMMUTABLE AS $$ SELECT (d + i)::date $$;
CREATE OR REPLACE FUNCTION kam.date_add(d timestamp, i interval) RETURNS timestamp LANGUAGE sql IMMUTABLE AS $$ SELECT (d + i)::timestamp(0) $$;

CREATE OR REPLACE FUNCTION kam.timestampdiff(unit text, a timestamp, b timestamp) RETURNS bigint LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE unit
        WHEN 'second' THEN trunc(extract(epoch FROM b - a))
        WHEN 'minute' THEN trunc(extract(epoch FROM b - a) / 60)
        WHEN 'hour'   THEN trunc(extract(epoch FROM b - a) / 3600)
        WHEN 'day'    THEN trunc(extract(epoch FROM b - a) / 86400)
        WHEN 'week'   THEN trunc(extract(epoch FROM b - a) / 604800)
        WHEN 'month'  THEN extract(year FROM age(b, a)) * 12 + extract(month FROM age(b, a))
        WHEN 'year'   THEN extract(year FROM age(b, a))
    END::bigint
$$;

-- week number, Monday first
CREATE OR REPLACE FUNCTION kam.yearweek(d date) RETURNS int LANGUAGE sql IMMUTABLE AS $$ SELECT (extract(isoyear FROM d) * 100 + extract(week FROM d))::int $$;

-- months between two YYYYMM periods
CREATE OR REPLACE FUNCTION kam.period_diff(a text, b text) RETURNS int LANGUAGE sql IMMUTABLE AS $$
    SELECT (left(a, 4)::int * 12 + right(a, 2)::int) - (left(b, 4)::int * 12 + right(b, 2)::int)
$$;

-- text to whole number: the digits at the start, otherwise 0
CREATE OR REPLACE FUNCTION kam.to_int(v text) RETURNS bigint LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN v IS NULL THEN NULL ELSE coalesce(substring(v FROM '^\s*(-?[0-9]{1,18})')::bigint, 0) END
$$;

CREATE OR REPLACE FUNCTION kam.json_key(v text, k text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
    RETURN v::jsonb ->> k;
EXCEPTION WHEN others THEN
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION kam.json_has(v text, k text) RETURNS int LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
    RETURN jsonb_exists(v::jsonb, k)::int;
EXCEPTION WHEN others THEN
    RETURN 0;
END $$;

CREATE TABLE IF NOT EXISTS "sessions_tb1" (
    "Key1"                VARCHAR(64) PRIMARY KEY,               -- SHA-256 of the cookie, never the cookie itself
    "Data1"               TEXT NOT NULL,                         -- encrypted with APP_KEY
    "Seen1"               TIMESTAMP(0) NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Manila')
);
CREATE INDEX IF NOT EXISTS "ix_ses_seen" ON "sessions_tb1" ("Seen1");

CREATE TABLE IF NOT EXISTS "filedata_tb1" (
    "Path1"               VARCHAR(255) PRIMARY KEY,              -- = files_tb1.Path1
    "Data1"               TEXT NOT NULL,                         -- base64
    "FDTdate1"            TIMESTAMP(0) NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Manila')
);

ALTER TABLE "sessions_tb1" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "filedata_tb1" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON "sessions_tb1", "filedata_tb1" FROM %I', r);
            EXECUTE format('REVOKE ALL ON SCHEMA kam FROM %I', r);
        END IF;
    END LOOP;
END $$;

COMMIT;

SELECT 'ONLINE SUPPORT READY' AS result;
