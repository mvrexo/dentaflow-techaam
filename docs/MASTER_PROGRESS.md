# DENTAFLOW — MASTER PROGRESS

Last updated: 2026-12-01 09:23
Status: **DEVELOPMENT INCOMPLETE** (not a release candidate)

## Verified baseline

| Layer | State |
|---|---|
| Patient app (`index.html`) | Verified: 7-screen booking flow, real availability, registration, success reference |
| Patient appointment lookup (`appointments.html`) | Verified: reference + token, status chip, masking |
| Staff app (`staff.html`) | Verified: dashboard, appointments, detail + lifecycle bar, calendar, patients, dentists, chairs, services, analytics, settings (read-only) |
| Staff booking | Verified end-to-end: `DF-MX3ZES8K4CP` created via the UI |
| Staff reschedule (backend) | Verified: `DF-MX3ZES8K4CP` -> CANCELLED, `DF-MX3ZHUO5JZD` -> CONFIRMED |
| Staff reschedule (UI click-path) | **VERIFIED 2026-12-01 09:44**: preselect service/dentist/date, review, submit -> DF-MX41A9BT1IQ; DF-MX3ZHUO5JZD CANCELLED |
| Dentist working hours | **VERIFIED 2026-12-01 09:44**: UI save removed Saturday (11 -> 10 periods), Sat 60? no: 40 -> 0, Fri 60 unchanged, exact restore -> 40 |
| **Blocks API (T-01)** | **VERIFIED 2026-12-01 09:31**: auth, create, list, overlap, invalid input, deactivate, partial-day availability (60 -> 32 -> 60) |
| Local gateway (`serve.py`) | Verified keyless loopback session, key injected server-side |
| Empty patient cleanup | Done: 9 -> 3 rows, 6 removed, 0 valid records touched |

## Published workflows (7)

DENTAL_00_Catalogue_Health, DENTAL_02_Availability, DENTAL_03_Create_Appointment,
DENTAL_04_Appointment_Management, DENTAL_05_Staff, DENTAL_06_Admin, DENTAL_07_Patient.

Unpublished: DENTAL_08_Maintenance (cleanup finished).

Published: DENTAL_09_Blocks (`prm1rw1SdJqekEXW`) — blocks write path, verified.
Published: DENTAL_10_Settings (`41OYV6sU5ASQQCad`) — allowlisted clinic settings.
Published: DENTAL_03_Create_Appointment — re-validates hours/blocks with the same rules as availability.
DENTAL_02_Availability — modified twice today (midnight minutes, block scope) and republished.

## Release gate status

| Gate | State | Reason |
|---|---|---|
| A Functional completeness | PASS (core) | patient + staff + booking + leave + downtime + settings done |
| B Business logic | PASS | availability (store-aware), creation and reschedule share one rule set |
| C Data integrity | **FAIL 2026-12-01 10:06** | concurrent registration created 5 duplicate patients (no unique constraint) |
| D Concurrency | **FAIL 2026-12-01 10:06** | same-slot races converge, but a double reschedule produced TWO confirmed appointments from one |
| E Security | **PASS (core) 2026-12-01 09:52** | staff accounts (scrypt), sessions, CSRF, roles, rate limit, audit log; HTTPS at deploy |
| F Privacy | PARTIAL | masking + audit log + classification done; envs share one DB |
| G UI/UX | PASS | mobile shell, no overflow, premium design intact |
| H Testing | FAIL | mandatory modules untested because unbuilt |
| I Documentation | PARTIAL | V7-V10 docs exist; RC manual set missing |
| J Deployment prep | PARTIAL 2026-12-01 10:36 | Vercel files + `.env` table + PG DDL prepared; availability now store-aware; no Vercel/PG to test against |

## Exact next action

Analytics → store (last shared read), then PostgreSQL provisioning and a Vercel preview deployment.


## i18n — 2026-12-01 10:58

Engine + 91-key dictionaries (ms-MY/en), language selector on staff login, staff Settings and patient home.
Login, Settings and patient home are fully translated; the remaining screens still hold Malay literals.
Validator passes (`node scripts/i18n-check.js`). Local commit made; not pushed.
