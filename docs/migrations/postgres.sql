-- DentaFlow V1.0 — PostgreSQL schema (Option C)
-- Apply once per environment (development, production) against a dedicated database.
-- Requires: CREATE EXTENSION btree_gist;  (for interval exclusion constraints)
--
-- Roles (example):
--   CREATE ROLE dentalflow_app LOGIN PASSWORD '***';
--   GRANT CONNECT ON DATABASE dentalflow TO dentalflow_app;
--   GRANT USAGE ON SCHEMA public TO dentalflow_app;
--   GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO dentalflow_app;
--   -- no DELETE: records are cancelled, never removed

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS patients (
    id                    BIGSERIAL PRIMARY KEY,
    patient_id            TEXT NOT NULL UNIQUE,
    full_name             TEXT NOT NULL,
    identification_lookup TEXT NOT NULL UNIQUE,
    identification_masked TEXT,
    phone_number          TEXT,
    record_class          TEXT NOT NULL DEFAULT 'UNKNOWN'
                          CHECK (record_class IN ('TEST','OPERATIONAL','UNKNOWN')),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS appointments (
    id               BIGSERIAL PRIMARY KEY,
    appointment_id   TEXT NOT NULL UNIQUE,
    booking_reference TEXT NOT NULL UNIQUE,
    patient_reference TEXT NOT NULL,
    patient_name     TEXT,
    service_code     TEXT NOT NULL,
    service_name     TEXT,
    dentist_id       TEXT,
    dentist_name     TEXT,
    resource_id      TEXT,
    resource_name    TEXT,
    start_at         TIMESTAMPTZ NOT NULL,
    end_at           TIMESTAMPTZ NOT NULL,
    reserved_start_at TIMESTAMPTZ,
    reserved_end_at   TIMESTAMPTZ,
    status           TEXT NOT NULL
                     CHECK (status IN ('PENDING_CONFIRMATION','CONFIRMED','CHECKED_IN',
                                       'IN_PROGRESS','COMPLETED','CANCELLED','NO_SHOW')),
    access_token     TEXT NOT NULL,
    idempotency_key  TEXT UNIQUE,
    record_class     TEXT NOT NULL DEFAULT 'UNKNOWN'
                     CHECK (record_class IN ('TEST','OPERATIONAL','UNKNOWN')),
    replaced_by      TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ,
    CHECK (end_at > start_at)
);

-- true interval protection, enforced by the database itself
ALTER TABLE appointments
    ADD CONSTRAINT ex_dentist_interval
    EXCLUDE USING gist (dentist_id WITH =, tstzrange(start_at, end_at) WITH &&)
    WHERE (status IN ('PENDING_CONFIRMATION','CONFIRMED','CHECKED_IN','IN_PROGRESS'));

ALTER TABLE appointments
    ADD CONSTRAINT ex_chair_interval
    EXCLUDE USING gist (resource_id WITH =, tstzrange(start_at, end_at) WITH &&)
    WHERE (status IN ('PENDING_CONFIRMATION','CONFIRMED','CHECKED_IN','IN_PROGRESS'));

CREATE INDEX IF NOT EXISTS ix_appt_day ON appointments (start_at);
CREATE INDEX IF NOT EXISTS ix_appt_patient ON appointments (patient_reference);

CREATE TABLE IF NOT EXISTS blocks (
    block_id        TEXT PRIMARY KEY,
    dentist_id      TEXT,
    resource_id     TEXT,
    start_at        TIMESTAMPTZ NOT NULL,
    end_at          TIMESTAMPTZ NOT NULL,
    reason_category TEXT NOT NULL DEFAULT 'UNAVAILABLE',
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_at > start_at),
    CHECK (dentist_id IS NOT NULL OR resource_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS idempotency (
    key            TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL REFERENCES appointments(appointment_id),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit (
    id      BIGSERIAL PRIMARY KEY,
    ts      TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor   TEXT,
    role    TEXT,
    action  TEXT NOT NULL,
    detail  TEXT,
    outcome TEXT
);

-- Rollback: DROP TABLE audit, idempotency, blocks, appointments, patients CASCADE;
-- No data migration is performed by this file. Existing n8n records are not touched.
