# V10 Changelog (partial delivery)

## Phase 0 — completed

- Backup: `techaam-dental_20261201_0847_pre-v10-complete-operations.zip` (91 files, 24.12 MB).
- New workflow `DENTAL_08_Maintenance` (`pYCGKttaAZ9RyQYV`): deletes ONE patient row per call, and only
  after re-proving it has no id, name, lookup or phone and no linked appointment.
- Removed **6** empty rows (internal ids 2–7). Rows 1, 8, 9 refused (real patients, including the
  project owner's own record).
- `DENTAL_Patients`: 9 → 3 rows.

## Phase 1 — staff-assisted booking: implemented

| Piece | Detail |
|---|---|
| Entry points | "+ Tempahan Baharu" on the dashboard; the same flow is reachable from appointments, calendar (via dashboard) and patient profile is a follow-up |
| Screen 1 | `#/booking/patient` — existing patient search or new patient (name/IC/phone → `POST /patients/register`) |
| Screen 2 | `#/booking/slot` — service chips, dentist selector, 7-day strip, live slots from `GET /availability` |
| Screen 3 | `#/booking/confirm` — summary, submit through `POST /appointments` (same engine as the patient app) |
| Result | reference + dentist + chair, "Tempahan baharu" / "Lihat temujanji" |

Verified live: appointment `DF-MX3ZES8K4CP` created for `PT-YPHZTRFX` on 5 Dec 09:05, Pemeriksaan Gigi,
appears in the staff list.

## Phase 2 — staff rescheduling: implemented, backend verified

- "Jadual Semula" on appointment detail opens the slot screen in reschedule mode (label "Jadual semula DF-…").
- Submit calls `POST /appointments/action` with `RESCHEDULE`, through the local gateway.
- Backend verified by direct call: `DF-MX3ZES8K4CP` (5 Dec) → **CANCELLED**, new `DF-MX3ZHUO5JZD`
  (6 Dec) **CONFIRMED**, patient preserved.
- Fix: `DentalAPI.action()` now always routes through `/local/action` in local mode (it previously
  skipped the gateway, so staff actions failed with 403).

## Phases 3–5 — NOT implemented

Dentist working hours, chair downtime and editable clinic settings were **not built** in this pass.
They require changes inside `DENTAL_02`/`DENTAL_03` and new admin endpoints; no partial code was left
behind, and no UI control pretends to work.

## Phase 7/8 — not implemented

Record classification (TEST/OPERATIONAL/UNKNOWN) and concurrency protection were not started.
Concurrency remains unproven; the limitation is unchanged from V9.

## Files changed

`staff.html` (3 booking screens + start button), `js/staff-app.js` (booking module, reschedule entry,
back navigation), `js/api.js` (action routing through the gateway).

## Data written during testing

`DF-MX3ZES8K4CP` (5 Dec, cancelled by reschedule) → `DF-MX3ZHUO5JZD` (6 Dec) for patient
`PT-YPHZTRFX` (the project owner's own test record).
