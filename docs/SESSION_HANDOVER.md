# SESSION HANDOVER

Written: 2026-12-01 09:44

## Verified this session

| Task | Evidence |
|---|---|
| T-01 Blocks API | `DENTAL_09_Blocks` (`prm1rw1SdJqekEXW`), auth/create/list/deactivate/overlap |
| K-08 + chair scope | `DENTAL_02` minutes are day-relative; block scope per dentist/chair |
| T-02 Dentist leave | screen `#/dentists/leave`, full-day 60 -> 0 -> 60 |
| T-03 Chair downtime | screen `#/chairs/downtime`; 1 chair blocked -> 60 (fallback), 3 blocked -> 0 |
| T-05 Booking validation | `DENTAL_03` same rules; 4 negative tests rejected, no rows written |
| T-04 Clinic settings | `DENTAL_10_Settings` (`41OYV6sU5ASQQCad`) + settings form; open 09:00 -> 60, 10:00 -> 56 |
| T-06 Reschedule UI | full browser path; `DF-MX3ZHUO5JZD` -> CANCELLED, `DF-MX41A9BT1IQ` CONFIRMED |
| T-07 Hours UI save | Saturday removed 11 -> 10 periods, availability 40 -> 0, restored |

Published workflows now: 00, 02 (modified), 03 (modified), 04, 05, 06, 07, 09, 10. Unpublished: 08.

## Test data left behind

`DENTAL_Blocks`: 12 rows, all `active = false`.
Appointment `DF-MX41A9BT1IQ` (7 Dec, 09:05, Pemeriksaan Gigi) is the reschedule target; `DF-MX3ZHUO5JZD` is its cancelled predecessor.

## Next tasks, in dependency order

1. **T-09 concurrency (release blocking)** — fire parallel identical booking requests; if duplicates land, document
   the Data Tables limitation and propose a reservation/idempotency approach. Do not claim atomicity without evidence.
2. **T-10 production authentication** — individual staff accounts, CSRF, session fixation, disable keyless in production.
3. **T-08 classification** — additive `record_class` on appointments; analytics filter.
4. Manuals + release package (only after the above).


## Added 2026-12-01 09:52 — T-10 production authentication

`serve.py` now runs in `DEVELOPMENT` (default) or `PRODUCTION` mode; production refuses keyless sessions.
Accounts live in `staff.db` (SQLite, scrypt hashes). All writes require `X-CSRF-Token`. Roles: `admin`
(full) and `staff` (read + appointment actions, no catalogue/settings/blocks writes). Audit log in
`audit.log`. Screens: production login form on `staff.html`.

Test accounts created locally for verification (change or delete before release):
`admin.mariah` (admin) and `staff.anis` (staff).

Next: T-08 classification, responsive regression (320/390/430/834/1440), manuals, `.env.example`,
sanitised package.


## Added 2026-12-01 10:01 — T-08 classification

`DENTAL_Appointments.record_class` (additive). Default is UNKNOWN by absence, never bulk-assigned.
`DENTAL_11_Classify` (`q9lszrn4ZpT0WbNe`) marks one record at a time; TEST needs `confirm: true`.
`/staff/analytics?class=` filters; the analytics screen has class chips and a summary line.
7 test bookings marked TEST, 36 records remain UNKNOWN, 0 OPERATIONAL.

**Environment fact:** 8789 and 8790 share the same n8n project and Data Tables — the port is not an
isolation boundary. Recorded as a blocker for real clinic use.


## Added 2026-12-01 10:06 — concurrency proof, isolation decision, config example

**Proven defects (release blocking):**
- C-1: 5 parallel registrations of one identity → 5 patient rows (`PT-TNHFS9VU`, `PT-7W63P7BE`,
  `PT-ZD7NCW7B`, `PT-HQ65M5ZH`, `PT-6EJ8NJFS`, name "UJIAN KONKUREN" — fictional test artefacts, keep as evidence).
- D-1: `DF-MX41A9BT1IQ` rescheduled twice in parallel → `DF-MX4232UKZHB` + `DF-MX4232W7NRJ`, both CONFIRMED.

**What already passes:** same-slot races (1 winner), overlapping intervals (1 winner), idempotency key
(1 row), patient vs staff booking (1 winner).

**Decision needed:** `docs/V10_ENVIRONMENT_ISOLATION.md` — Option A (second n8n instance) or Option C
(phased SQLite/PostgreSQL behind the gateway, fixes C-1 and D-1 with real constraints). No migration
started; nothing to roll back.

**Config:** `.env.example` at the project root documents every gateway variable.

**Next action after approval:** phase 1 of Option C — `db.py` + schema with `UNIQUE(dentist_id, start_at)`
and `UNIQUE(identification_lookup)`, read-only shadow comparison, then flip writes behind
`DENTAFLOW_WRITE_BACKEND`.
