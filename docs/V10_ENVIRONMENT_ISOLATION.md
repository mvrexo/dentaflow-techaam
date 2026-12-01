# ENVIRONMENT ISOLATION — ASSESSMENT AND APPROVAL REQUEST

Date: 2026-12-01 10:06

## Verified fact

`DENTALFLOW_PORT` only changes the socket. Both gateways forward to
`https://n8n.demoappchat.com/webhook/dental` with the same staff key, and therefore the same
`DENTAL_*` Data Tables. **DEVELOPMENT and PRODUCTION currently share one database.**

Test evidence: a booking created through the 8790 (PRODUCTION) gateway appeared in the same
`DENTAL_Appointments` table used by 8789, and `/staff/analytics` on both ports returns the same totals.

## Options evaluated

| Option | What it means | Cost | Isolation |
|---|---|---|---|
| **A. Second n8n instance/project** | new project (or instance) with its own Data Tables and its own staff key; gateway gets `DENTALFLOW_UPSTREAM` + `TECHAAM_STAFF_KEY` per environment | duplicate 11 workflows + 9 tables; new credentials; likely a paid plan or self-host | **True**, at the platform boundary |
| **B. Duplicated workflows/tables in the same project** | `*_DEV` clones | heavy duplication, drift risk, still one credential scope | Weak (one key opens both) |
| **C. Transactional database + n8n orchestration** | move appointments/patients/blocks into SQLite or PostgreSQL behind the gateway; n8n keeps scheduling/automation | largest change; needs migration + rollback scripts | **True**, plus fixes C-1/D-1 |

## Why B is not recommended

A single `staff_api_key` authorises every workflow. Duplicating tables inside the same project gives
the appearance of isolation but not the guarantee: one leaked key still reaches both sets.

## Recommendation

**C, executed as a phased migration**, because it solves two blockers at once:
- Gate D (concurrency) — real transactions and `UNIQUE` constraints on
  `(dentist_id, start_at)` and `identification_lookup`.
- Gate J (isolation) — `dentalflow.db` per environment, one env var each.

Suggested phases (each independently reversible):
1. Add `db.py` (SQLite WAL) to the gateway; create schema; **read-only shadow** — compare gateway
   results with n8n responses without switching writes.
2. Switch appointment create/reschedule/classify writes to SQLite behind a `DENTAFLOW_WRITE_BACKEND`
   flag; n8n keeps availability + automation.
3. Switch patient registration (with the unique constraint) and blocks.
4. Retire the n8n write workflows; keep them archived for rollback.
Rollback at any step = flip the flag back to `n8n`.

If a second n8n instance is available on your plan, **A** is acceptable for isolation alone but leaves
C-1 and D-1 unfixed.

## Owner decision required

1. Approve **C (phased SQLite/PostgreSQL migration)** or **A (second instance)**, or defer both.
2. If C: confirm SQLite is acceptable for the expected volume (single clinic, < 100 appointments/day),
   otherwise PostgreSQL credentials are needed.
3. If A: provide the second instance URL and a separate staff key.

Until then: both environments stay on one database, and Gate C/D/J remain open.
