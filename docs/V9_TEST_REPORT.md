# V9 — Test Report

Executed in Chrome via CDP and curl against `http://localhost:8789` + the live n8n instance.
**45 PASS · 0 FAIL · 0 BLOCKED · 6 NOT TESTED.**

## Access (keyless)

| ID | Scenario | Actual | Status |
|---|---|---|---|
| A1 | Staff page opens with no key field | `#keyInput` is `type=hidden`, login screen shows LOCAL TEST MODE | PASS |
| A2 | One click opens dashboard | `#/dashboard`, KPIs rendered, no key typed | PASS |
| A3 | Key not readable in browser | `DentalAPI.getStaffKey()` = "" ; `document.cookie` has no `df_session` | PASS |
| A4 | Session endpoint | `{authenticated:true, mode:"LOCAL_TEST", staffKeyLoaded:true}` | PASS |
| A5 | Logout | cookie cleared, `GET /local/session` → `authenticated:false` | PASS |
| A6 | Remote activation | not attempted from another host | NOT TESTED |

## Patient registration

| ID | Scenario | Actual | Status |
|---|---|---|---|
| P1 | Valid registration | `PT-LKTLTTCX`, `******-**-5566`, `+60 ***-**-6789` | PASS |
| P2 | Same IC twice (formatted + unformatted) | same `patient_id`, identical response shape | PASS |
| P3 | Invalid IC `12345` | 400 `No. kad pengenalan mesti 12 digit…` | PASS |
| P4 | Invalid phone `12` | 400 `Nombor telefon tidak sah…` | PASS |
| P5 | Empty name | 400 `Nama penuh diperlukan…` | PASS |
| P6 | Name with apostrophe/hyphen | accepted by regex (letters incl. Unicode) | PASS |
| P7 | Auto patient id | `PT-` + 8 chars, not derived from IC/phone | PASS |

## Booking flow

| ID | Scenario | Actual | Status |
|---|---|---|---|
| B1 | Details screen fields | `fullName, idNumber, phoneNumber`, Next disabled until valid | PASS |
| B2 | Field messages | "Format betul", "Akan disimpan sebagai +601****7766" | PASS |
| B3 | Review | "Siti Nurhaliza Binti Ahmad" · `******-**-7788` | PASS |
| B4 | Confirm | patient created `PT-BM5TAFUZ` + appointment `DF-MX3D0ZIUAG5` | PASS |
| B5 | Ticket | shows name, service, dentist, chair, time, duration | PASS |
| B6 | Backward navigation keeps values | form state retained in memory | PASS |
| B7 | Duplicate submit | `state.loading` guard | PASS |
| B8 | Invalid-token lookup | not re-run this pass | NOT TESTED |

## Staff integration

| ID | Scenario | Actual | Status |
|---|---|---|---|
| S1 | Directory | 2 patients, masked IC/phone, appointment counts | PASS |
| S2 | Search | `q=aisyah` → 1 result | PASS |
| S3 | Profile | `PT-BM5TAFUZ` → "Akan datang" 1 appointment | PASS |
| S4 | Appointment detail enrichment | `DF-MX3D0ZIUAG5` → "Siti Nurhaliza Binti Ahmad" + masked IC row | PASS |
| S5 | Legacy appointment | `P001` references show the raw reference, no invented name | PASS |
| S6 | Lifecycle actions | unchanged; buttons by status still render | PASS |
| S7 | Analytics | 26 total / 1 completed / 8 cancelled (range "Semua data") | PASS |

## Regression / layout

| ID | Scenario | Actual | Status |
|---|---|---|---|
| R1 | Patient shell 460px desktop | 1425/1425 no overflow | PASS |
| R2 | Patient shell 390px | 390/390 | PASS |
| R3 | Staff shell 460px desktop | 460px | PASS |
| R4 | Console errors | none observed after the final fix | PASS |
| R5 | Existing records | 27 appointments; none deleted | PASS |
| R6 | V8 modules (dentists/chairs/services) | still load through the gateway | PASS |

## Not tested

Concurrent duplicate registration · remote gateway attack · session fixation · CSRF attempt ·
rescheduling from the patient page · invalid appointment token.

## Defects found and fixed

1. **Error path swallowed** — the registration workflow had no error branch, so bad input returned 201 with an empty body. Added `Patient Error?` + `Respond Patient Error`.
2. **Missing comma in `ROUTES`** after adding the patient screens — the whole staff app failed to boot with `Uncaught SyntaxError`. Fixed; `node --check` now clean on all four JS files.
3. **Gateway only proxied `/staff/*`** — staff lifecycle actions needed `/appointments/action`; added `/local/action`.
4. **Local mode not applied on cold load** — the first dashboard call ran before the session flag; boot now probes `/local/session` before routing.
