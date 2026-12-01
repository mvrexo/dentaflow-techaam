# V10.1 — PROGRESS CHECKPOINT

Updated: 2026-12-01 09:05

## Last completed phase

**Phase 1 (dentist working hours) — editor built and the backend rule proven.**

## Last verified test

Removing Friday from Dr. Hakim Iskandar's `working_hours` (via `POST /staff/catalogue`):

| State | Fri 4 Dec | Sat 5 Dec |
|---|---|---|
| Baseline | 60 slots | 40 slots |
| Without Friday | **0 slots** | 40 slots |
| After exact restore | 60 slots | 40 slots |

Non-destructive: the original 11-period JSON was captured first and written back verbatim.

## Modified files

- `staff.html` — new `#/dentists/hours` screen; "+ Tempahan Baharu" on the appointment list
  and calendar; "Tempah" on the patient profile.
- `js/staff-app.js` — weekly working-hours editor (`renderHours`, `syncHoursDraft`,
  `validateHours`, `saveHours`), "Waktu bekerja & rehat" entry in the dentist sheet,
  reschedule preselection (service, dentist, date, patient), profile booking entry.
- `js/api.js` — unchanged in this pass.

## Modified workflows

- `DENTAL_08_Maintenance` (`pYCGKttaAZ9RyQYV`) — **unpublished** (cleanup finished, no
  application dependency). Definition and `docs/V10_CHANGELOG.md` kept.
- No other workflow changed.

## Database changes

- None. One temporary write to `DENTAL_Dentists.working_hours_json` for Dr. Hakim, restored
  to the exact original value in the same run.

## Verified facts discovered this pass

1. `DENTAL_02_Availability` already filters slots by `working_hours_json` per dentist and by the
   clinic's `dental_open_time`/`dental_close_time` settings, and already reads `DENTAL_Blocks`.
   So working hours, breaks and clinic hours are **enforced by the backend today**.
2. `DENTAL_06_Admin` already exposes and writes `working_hours` on the dentist resource.
3. Only `DEN-HAKIM` has working hours; `DEN-77GBB6`, `DEN-CCP5MX`, `DEN-AISYAH` have `[]` and
   therefore produce **no** slots.

## Remaining tasks

| Task | Blocker |
|---|---|
| Dentist leave / partial-day unavailability | needs a write endpoint for `DENTAL_Blocks` (none exists) |
| Chair downtime | same — `DENTAL_Blocks` is read by DENTAL_02 but has no write API |
| Editable clinic settings | `DENTAL_06` has no settings resource; needs a settings write endpoint |
| Unified availability assertions in DENTAL_03 | DENTAL_03 validates conflicts but not hours/blocks — needs a rule-sharing pass |
| Test/operational classification | not started |
| Concurrency protection | not started; n8n Data Tables have no unique constraint |

## Exact next implementation step

Add a `blocks` resource to `DENTAL_06_Admin` (`GET`/`POST /staff/catalogue?resource=blocks`) with
validation `end_at > start_at` and overlap rejection; then build the "Penyelenggaraan Kerusi" screen
on top of it. DENTAL_02 already consumes `DENTAL_Blocks`, so chair downtime becomes enforceable
without touching the availability engine.

---

# V10.2 UPDATE — 2026-12-01 09:20

## Completed this pass

- Fresh backup: `techaam-dental_20261201_0900_pre-v10.1-scheduling.zip` (101 files, 27.71 MB).
- Confirmed `DENTAL_Blocks` schema (8 columns): `block_id`, `dentist_id`, `resource_id`, `start_at`,
  `end_at`, `reason_category`, `active`, `created_at`. **No free-text reason column exists.**
- Confirmed how DENTAL_02 consumes blocks: row must be `active` and its `start_at` date must equal the
  queried date; dentist blocks filter by `dentist_id`, chair blocks by `resource_id`.
- Built `DENTAL_09_Blocks` (`NjhpCTdzjfDu1Diu`) with staff-key auth, create/deactivate/list, overlap
  rejection, affected-appointment conflict detection and a 31-day cap.

## BLOCKED - the blocks API is not functional

| Test | Expected | Actual |
|---|---|---|
| POST without key | 401 | **401 PASS** |
| POST action=list | 200 + list | 200 + {blocks:[],total:0} **PASS** |
| POST action=create | 201 + block_id | 200 + list payload, no row written |
| POST action=deactivate with unknown id | 404 NOT_FOUND | 200 + list payload |
| Rows in DENTAL_Blocks after create attempts | 1+ | **0** |

Every POST executes the list branch, so `action` never reaches the dispatch. The deployed draft reads
correctly (`const action = String(body.action || 'create')` sits before the list branch), so either the
published version differs from the draft or the webhook body is not visible as `json.body` in this
execution context.

**Action taken:** the workflow was **unpublished** (the endpoint now returns 404) so no half-working
administrative endpoint stays exposed. Its definition is kept at
`scratch/techaam/dental/wf_d09.js`.

## Not started

Dentist leave UI, chair downtime UI, clinic settings API and UI, final booking validation in
DENTAL_03/DENTAL_04, TEST/OPERATIONAL classification, concurrency protection.

## Exact next steps, in order

1. Split the dispatch into two webhook paths - `dental/staff/blocks/list` and
   `dental/staff/blocks/write` - so one branch can never shadow the other, and prove an insert
   writes a row before building any UI.
2. Add POST-only `blocks()` / `saveBlock()` to `js/api.js`.
3. Build the leave screen on the verified write path, then chair downtime (same API).
4. Then the settings resource, then DENTAL_03 reuse of the same rules.
