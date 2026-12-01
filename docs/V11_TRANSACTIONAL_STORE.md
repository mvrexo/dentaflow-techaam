# TRANSACTIONAL STORE (V11) — IMPLEMENTATION AND EVIDENCE

Date: 2026-12-01 10:17

## What exists now

| File | Role |
|---|---|
| `db.py` | transactional store: schema, constraints, atomic booking/reschedule/register/block |
| `serve.py` | gateway routes writes to `db.py` when `DENTAFLOW_WRITE_BACKEND=db` (default) |
| `dentalflow.db` | DEVELOPMENT data (separate file) |
| `dentalflow_prod.db` | PRODUCTION-SIM data (separate file) |
| `staff.db` / `staff_prod.db` | separate staff accounts per environment |

## Schema and constraints

- `patients.identification_lookup` — **UNIQUE** (one identity per IC)
- `appointments` — partial **UNIQUE**(dentist_id, start_at) and **UNIQUE**(resource_id, start_at) for active
  statuses; interval overlap rejected inside the write transaction
- `appointments.booking_reference`, `appointment_id`, `idempotency_key` — UNIQUE
- `blocks` — overlap rejected per dentist/chair inside the transaction
- `idempotency` table — persistent replay protection
- `audit` table — actor, role, action, detail, outcome

## Concurrency results (actual, engine level)

| Test | Result |
|---|---|
| 5 parallel registrations, same IC | **1 created, 4 x 409 REGISTRATION_REFUSED** |
| 4 parallel bookings, same slot | **1 created, 3 x 409 SLOT_TAKEN** |
| 2 parallel reschedules of one appointment | **1 replacement, other 409 INVALID_TRANSITION** |
| Overlap: same dentist, other chair | 409 SLOT_TAKEN |
| Overlap: other dentist, same chair | 409 CHAIR_UNAVAILABLE |
| Overlap: different dentist + different chair | 201 (control, correct) |
| Idempotency replay (same key twice) | same booking reference, second returns `idempotent_replay: true` |
| Failed reschedule | original stays CONFIRMED (transaction rollback) |

Indexes and transaction serialisation are the protection — not post-insert optimism. This is a genuine
change of mechanism from DENTAL_03/DENTAL_04.

## Environment separation — VERIFIED 2026-12-01 10:27

- Isolated stores: DEV `dentalflow.db` (3 patients, 3 appointments) vs PROD `dentalflow_prod.db`
  (2 patients, 0 appointments). Verified through the API, not just by file location.
- Staff accounts are isolated: `admin.prod` works on 8790; `admin.mariah` is rejected there (401).
- Keyless: 8789 allows it, 8790 returns 403.
- Patient directory, patient profile, appointment list and blocks all read from the store — the earlier
  0-row/52-row inconsistency was caused by the route intercept never being inserted; fixed and re-verified.
- Clinic settings: DEV can read, **cannot write** (`403 SETTINGS_PRODUCTION_ONLY`), so a local test can no
  longer change the shared n8n configuration.
- Fail-closed: PRODUCTION with no active staff account exits with `FATAL ... exit 3` and never binds a port.
- **Still shared:** `/staff/analytics` and availability (`DENTAL_02`) are computed by n8n from n8n data, so
  analytics on either port see the same figures and availability does not yet read the store's bookings.

## PostgreSQL

`db.py` supports `postgresql://...` through psycopg. It is **not installed on this machine** and no
PostgreSQL server is running, so PostgreSQL was not executed here. `docs/migrations/postgres.sql` must be
applied (btree_gist EXCLUDE constraints give true interval safety) before production cutover.

## Known limits

1. SQLite serialises writers with BEGIN IMMEDIATE — correct for one gateway process, not a cluster.
2. Read/analytics endpoints still call n8n; dual-source risk until they are switched.
3. Availability is still computed by DENTAL_02 (n8n) and does not yet read the store's blocks/appointments.
4. No migration of existing n8n records into the store yet (deliberate — needs owner approval).


## Isolation acceptance tests (actual)

| # | Test | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | Dev appointment not in production | prod 0 | dev 3 / prod 0 | PASS |
| 2 | Dev clinic settings cannot modify production | 403 | 403 `SETTINGS_PRODUCTION_ONLY`, n8n still 09:00 | PASS |
| 3 | Dev patient search cannot retrieve prod patients | no overlap | dev 3 (UJIAN DB …), prod 2 (…PROD), no leak | PASS |
| 4 | Prod analytics exclude dev fixtures | separate | **same n8n figures** | FAIL |
| 5 | Dev credentials cannot authorise prod | 401 | 401 | PASS |
| 6 | Prod keyless disabled | 403 | 403 | PASS |
| 7 | Fail closed when config missing | refuse to start | FATAL, exit 3, no listener | PASS |
