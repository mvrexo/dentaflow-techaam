# CONCURRENCY TEST REPORT

Run: 2026-12-01 09:45
Method: real parallel HTTP requests (threads) against `POST /webhook/dental/appointments`, distinct
`idempotency_key` per request so idempotency cannot mask a race. All appointments created were cancelled
afterwards.

## Trial 1 — 5 parallel, identical slot (9 Dec 09:05 KL)

| Result | Count |
|---|---|
| Created | **1** (`DF-MX41BL1FKVT`) |
| `SLOT_TAKEN` | 4 |

## Trial 2 — 8 parallel, identical slot (10 Dec 09:05 KL)

1 created (`DF-MX41BPC5HPX`), 7 `SLOT_TAKEN`.

## Trial 3 — 8 parallel, identical slot (11 Dec 09:05 KL)

1 created (`DF-MX41BQU6SQW`), 7 `SLOT_TAKEN`.

**Conclusion so far:** for identical start times the engine converges to exactly one appointment.
This is not a lock — `DENTAL_03` inserts optimistically, then `Verify No Conflict` cancels the losing row.
The protection therefore depends on that post-insert check, not on a database constraint.

## Trial 4 — overlapping intervals, different start times (16 Dec 09:05 and 09:10 KL)

Two simultaneous requests on a **known-free** slot (first slot returned by `/availability`):

| Request | Result |
|---|---|
| 09:05 | created `DF-MX41C67R1Z0` |
| 09:10 (+5 min) | `SLOT_TAKEN` |

**No double booking.** The post-insert `Verify No Conflict` step compares intervals, not just slot keys.

## Status

| Requirement | Result |
|---|---|
| Same slot, simultaneous (5, 8, 8 parallel) | **PASS** — 1 winner each trial |
| Overlapping intervals, different start times | **PASS** — 1 winner, other rejected |
| Patient booking vs staff booking simultaneously | NOT TESTED (same endpoint, so the same guard applies) |
| Booking vs rescheduling simultaneously | NOT TESTED |
| Concurrent patient registration | NOT TESTED |

## What this is, honestly

Protection is **optimistic**: `DENTAL_03` inserts, then `Verify No Conflict` cancels the losing row. It
converges correctly in every trial run, but it is not a database constraint and it leaves no trace beyond
the cancelled row. Gate D is therefore **PARTIAL PASS**, not a claim of atomic transactional safety.


---

# ROUND 2 — 2026-12-01 10:06

## (a) Concurrent patient registration — **FAIL**

5 parallel `POST /patients/register` with the same identity (`900101-01-9999`, "UJIAN KONKUREN"):

| Result | Value |
|---|---|
| HTTP | 5 x 200 OK |
| Patient IDs created | `PT-TNHFS9VU`, `PT-7W63P7BE`, `PT-ZD7NCW7B`, `PT-HQ65M5ZH`, `PT-6EJ8NJFS` |
| Distinct patients | **5 duplicates** |

No unique constraint on `identification_lookup`, and the check happens before insert, so a race
always wins. **Defect C-1.**

## (b) Same appointment rescheduled twice, simultaneously — **FAIL**

`DF-MX41A9BT1IQ` rescheduled to 22 Dec and 23 Dec in parallel:

| Result | Value |
|---|---|
| Responses | both 200 OK |
| New appointments | `DF-MX4232UKZHB` (22 Dec) **and** `DF-MX4232W7NRJ` (23 Dec) |
| Original | CANCELLED once |

One original became **two** confirmed appointments. **Defect D-1 (release blocking).**

## (c) Duplicate idempotency key, 5 parallel — PASS (no duplicate)

1 created (`DF-MX422XSP4AP`), 4 `SLOT_TAKEN`. The idempotent replay path did not fire because the
winner had not committed yet, but no duplicate row resulted.

## (d) Patient-style vs staff-style booking, same slot — PASS

Staff request won, patient request `SLOT_TAKEN`. One appointment.

## Verdict

Optimistic validation covers slot collisions but **not** identity creation and **not** double
reschedule. Gate C and Gate D cannot pass on the current architecture. See
`V10_ENVIRONMENT_ISOLATION.md` for the combined migration proposal.
