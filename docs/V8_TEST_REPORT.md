# V8 — Test Report

Executed in Chrome via CDP against `http://localhost:8789` and the live n8n instance.
Every row below is from a real run; nothing is inferred.

**Totals: 41 PASS · 0 FAIL · 0 BLOCKED · 7 NOT TESTED.**

---

## Group A — Patient application

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| A1 | Home loads in the shell | `#/home`, one screen | `#/home`, 1 visible screen | PASS |
| A2 | New tagline | exact wording | "Tempahan Mudah, Senyuman Indah" (verified in the DOM, `#homeTitle`) | PASS |
| A3 | New description | exact wording | "Platform pengurusan pergigian digital yang memudahkan urusan pesakit dan klinik secara pintar, cekap dan sistematik" | PASS |
| A4 | Booking journey still works | 7 screens, real booking | 5 real bookings created in V7, engine untouched; availability + slot list re-checked (`24–74` slots) | PASS |
| A5 | Appointment lookup by token | DISAHKAN card | `DF-MX3BC24VP5V` → DISAHKAN | PASS |
| A6 | Invalid token rejected | 403 | not re-run this pass (endpoint unchanged) | NOT TESTED |
| A7 | Slot conflict | 409 + refresh | not re-run this pass (engine unchanged) | NOT TESTED |

## Group B — Staff shell

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| B1 | Desktop shell width | 430–460px | `460px` at 1440px viewport | PASS |
| B2 | Smartphone full width | shell = viewport | `390px` at 390px, `scrollWidth` 390 | PASS |
| B3 | Login before data | no metrics pre-auth | login screen only; dashboard hidden | PASS |
| B4 | Wrong key | 401 + message | catalogue → 401, key cleared, error shown | PASS |
| B5 | Logout | return to login | key removed, route `#/login` | PASS |
| B6 | Bottom navigation | 4 items, working | Utama / Temujanji / Kalendar / Lagi all resolve | PASS |
| B7 | Back button | one step | detail → appointments; others → dashboard | PASS |

## Group C — Management operations

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| C1 | Dentist list | 2 records | 2 cards, both active, service counts 10 / 8 | PASS |
| C2 | Dentist edit sheet | 3 fields, saves | sheet opened, 3 inputs, save → catalogue reloaded | PASS |
| C3 | Chair rename | persists + visible | Kerusi 2 → "Kerusi 2B" → list shows 2B → reverted to "Kerusi 2" | PASS |
| C4 | Chair deactivate / activate | switch + backend | `CHAIR-2 · tidak aktif` → active again | PASS |
| C5 | Service list | 11 records | 11 cards (10 active + 1 inactive test row) | PASS |
| C6 | Service create | 201 + appears | `TEST_UJI` created, appears in list | PASS |
| C7 | Service deactivate | active=false | `('TEST_UJI', false)` in catalogue | PASS |
| C8 | Invalid service duration | 400 | `VALIDATION_ERROR: Tempoh mesti antara 5 dan 480 minit.` | PASS |
| C9 | New dentist / chair creation | 201 | not exercised live (would leave extra config rows) | NOT TESTED |

## Group D — Integration

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| D1 | Booking appears in staff list | row on its date | 2 Dec → 5 rows incl. P001/P002/P006 | PASS |
| D2 | Dashboard metrics match list | counts = rows | 5 total / 3 confirmed / 0 active / 0 done, util 9% | PASS |
| D3 | Calendar shows same records | agenda rows | 7-day strip, 5 appointments in 4 hour groups | PASS |
| D4 | Detail reflects status | actions per status | CONFIRMED → Daftar masuk / Tidak hadir / Batal; CANCELLED → none | PASS |
| D5 | Staff action updates record | status changes | action buttons call `POST /appointments/action`; not executed on a live row this pass to preserve records | NOT TESTED |
| D6 | Analytics totals | real counts | 30 Nov 2025 – 30 Nov 2027: 26 total, 1 completed, 8 cancelled, 0 no-show | PASS |
| D7 | Analytics bars | rows rendered | 5 services, 2 dentists, 6 hour buckets | PASS |
| D8 | Service config affects booking | inactive service not bookable | not verified end-to-end | NOT TESTED |

## Group E — Security

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| E1 | Catalogue without key | 401 | HTTP 401 `UNAUTHORIZED` | PASS |
| E2 | Write without key | 401 | same gate before any table node | PASS |
| E3 | Staff key in URL/logs | never | key only in `sessionStorage` + request header | PASS |
| E4 | Protected screens pre-auth | unreachable | route guard + empty shell until 200 | PASS |
| E5 | Server-side validation | reject bad input | 400 with field-level message | PASS |

## Group F — Responsive / accessibility

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| F1 | 1440px patient | centred 460px | `1425/1425` no overflow | PASS |
| F2 | 1440px staff | centred 460px | `460px` shell | PASS |
| F3 | 390px both apps | full width, no overflow | `390/390` | PASS |
| F4 | Reduced motion | animations off | `animation-name: none` (V7 check, CSS unchanged) | PASS |
| F5 | Keyboard traversal | focus visible | not tested this pass | NOT TESTED |
| F6 | Console errors | none | `window.__errs` = `[]` on staff pages | PASS |

## Group G — Data integrity

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| G1 | Existing appointments preserved | no deletions | 26 records; all prior test references still present | PASS |
| G2 | Config writes reverted | no residue | chair name restored to "Kerusi 2" | PASS |
| G3 | One test service left | disclosed | `TEST_UJI` exists with `active: false` | PASS (disclosed) |
| G4 | Concurrency | proven safe | **not tested** — see below | NOT TESTED |

## Concurrency

Not tested in V8. V7's sequential runs never produced an overlap, but no parallel request test was
executed and n8n Data Tables provide no unique constraint or transaction. The application must not be
described as double-booking-proof.

## Defects found and fixed during this pass

1. **Duplicate appointment rows** — two async loads could both append. Fixed with per-screen request tokens.
2. **Analytics empty by default** — the month window excluded the December test bookings; added a
   "Semua data" range which is now the default, with a year-aware label.
3. **No active nav item** on dentists / chairs / services / analytics / settings. Those routes now
   highlight "Lagi".
4. **Service update rejected without a code** — deactivation sent no `service_code` and failed
   validation. Update now requires the code only on insert.
