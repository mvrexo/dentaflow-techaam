# DATA CLASSIFICATION (T-08)

Run: 2026-12-01 10:01

## Model

| Value | Meaning | How it is assigned |
|---|---|---|
| `TEST` | created during development/QA | explicit staff action **with `confirm: true`** |
| `OPERATIONAL` | real clinic activity | explicit staff action only |
| `UNKNOWN` | no evidence either way | **default** for every record without a class |

Column: `DENTAL_Appointments.record_class` (string, additive; no existing column changed).

## What was actually done

- Column added; **no bulk backfill**. All 43 records read as `UNKNOWN` unless a human stated otherwise.
- 7 bookings created by me during V10 testing were marked `TEST` by explicit call:
  `DF-MX3ZES8K4CP`, `DF-MX3ZHUO5JZD`, `DF-MX41A9BT1IQ`, `DF-MX41BL1FKVT`, `DF-MX41BPC5HPX`,
  `DF-MX41BQU6SQW`, `DF-MX41C67R1Z0`.
- No record was marked `OPERATIONAL`: there is no evidence that any existing row is real clinic activity.

## API

`POST /webhook/dental/staff/classify` — staff key required (workflow `DENTAL_11_Classify`, `q9lszrn4ZpT0WbNe`).

| Case | Result |
|---|---|
| missing `booking_reference` | 400 `VALIDATION_ERROR` |
| invalid class | 400 `VALIDATION_ERROR` |
| unknown reference | 404 `NOT_FOUND` |
| `TEST` without `confirm:true` | 409 `CONFIRMATION_REQUIRED` |
| `TEST` with confirm | 200 |
| no staff key | 401 |

## Analytics

`GET /staff/analytics?class=TEST|OPERATIONAL|UNKNOWN` (omit for ALL).

Verified: ALL 43 = TEST 7 + OPERATIONAL 0 + UNKNOWN 36 (sum matches), UI chips switch correctly.

## IMPORTANT — environments share one database

`DENTALFLOW_PORT` changes only the listening port. Both gateways (8789 DEVELOPMENT, 8790 PRODUCTION)
forward to the **same n8n instance and the same `DENTAL_*` Data Tables**. There is no data separation.

Consequence: anything booked on 8790 lands in the same table as test bookings from 8789. Before a real
clinic uses this, either (a) a separate n8n project/instance for production, or (b) a `record_class`-aware
environment tag per write path is required. Recorded as a release blocker for Gate J.
