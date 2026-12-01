# V8 — System Audit and Feature Inventory

**Date:** 30 November 2026
**Method:** read-only inspection of the frontend files, the five published workflows and the six
`DENTAL_*` Data Tables, followed by browser verification of every visible control.

---

## 1. Frontend inventory (before V8)

| File | Role | Status found |
|---|---|---|
| `index.html` | patient app shell, 7 screens | working, V7 router |
| `appointments.html` | token lookup, confirm/cancel/reschedule | working |
| `staff.html` | **desktop dashboard** with sidebar | working but wrong form factor |
| `js/app.js` | patient hash router + guards | working |
| `js/booking.js` | booking state + API calls | working |
| `js/api.js` | fetch wrapper, 12 endpoints | working |
| `js/staff.js` | old desktop dashboard renderer | superseded by `staff-app.js` |
| `js/appointments.js` | patient token page | working |
| `js/mock.js` | prototype fixtures | **dead code, unreferenced** |
| `css/tokens.css`, `app.css`, `premium.css`, `shell.css` | design system | working |

### Placeholder / misleading content found and removed

| Finding | Where | Action |
|---|---|---|
| Chair utilisation "72%" and a filled weekly grid **before login** | old `staff.html` | page rewritten: no metrics exist before authentication |
| Static sample rows (Aisyah/Hakim, 09:10 …) | old `staff.html` | replaced by live `DENTAL_05` data |
| `SOON` badges on Kalendar / Doktor / Kerusi / Analitik | old sidebar | every module is now a working screen |
| `js/mock.js` fixtures | unreferenced file | left on disk for rollback, removed from the runtime |

## 2. Backend inventory

| Workflow | ID | Nodes | Endpoints | Status |
|---|---|---|---|---|
| DENTAL_00_Catalogue_Health | `APGYvJibErDHTPtj` | 7 | `/dental/health`, `/services`, `/dentists` | published |
| DENTAL_02_Availability | `v0FrQJu1oyCQv84L` | 8 | `/dental/availability` | published |
| DENTAL_03_Create_Appointment | `f4bige0JGgIi1R4l` | 12 | `POST /dental/appointments` | published |
| DENTAL_04_Appointment_Management | `YNm7wuESTJzXcIhB` | 19 | `GET /appointments`, `POST /appointments/action` | published |
| DENTAL_05_Staff | `GtRV3UPt2yywmQtd` | 16 | `/staff/appointments`, `/staff/dashboard`, `/staff/analytics` | published |
| **DENTAL_06_Admin (new)** | `EZOg3wS6XcWOZ0aj` | 30 | `GET/POST /dental/staff/catalogue` | published |

## 3. Database inventory

| Table | ID | Rows | Key fields |
|---|---|---|---|
| DENTAL_Appointments | `dji5H8lDk66Eo5Mp` | 26 | booking_reference, status, dentist_id, resource_id, start_at, end_at, duration_minutes_snapshot |
| DENTAL_Dentists | `lFhm7oNGvIBxMKcF` | 2 | dentist_id, display_name, title, service_codes_csv, working_hours_json, active |
| DENTAL_Resources | `k6pEzkcirRAEBMRD` | 2 | resource_id, resource_name, resource_type, active |
| DENTAL_Services | `7vKGgKX7eIxJZWxZ` | 11 (10 active + 1 test) | service_id, service_code, duration_minutes, prep/clean buffers, active |
| DENTAL_Blocks | `GmBSqLqKh6V7Y3Gn` | 0 | block_id, dentist_id, resource_id, start_at, end_at, reason_category |
| DENTAL_Patients | `b5Yaj94Op8y1KkiP` | 0 | patient_reference, notification_consent |
| TECHaAM_Settings | `SvBPPDM0EA5LVjL1` | 1 | setting_name `staff_api_key` |

No schema change was made. `DENTAL_Blocks` already exists for dentist/chair downtime but is not yet
wired to the availability engine.

## 4. Feature inventory after V8

| Module | Status | Evidence |
|---|---|---|
| Patient home + branding | IMPLEMENTED AND VERIFIED | new tagline/description rendered |
| Patient booking journey (7 screens) | IMPLEMENTED AND VERIFIED | booked `DF-MX3BC24VP5V` in V7, still works |
| My Appointments (token) | IMPLEMENTED AND VERIFIED | `DF-MX3BC24VP5V` → DISAHKAN |
| Staff login | IMPLEMENTED AND VERIFIED | 401 on bad key, session key on success |
| Staff dashboard | IMPLEMENTED AND VERIFIED | 2 Dec: 5 / 3 / 0 / 0, utilisation 9%, 5 rows |
| Appointment list + filters + search | IMPLEMENTED AND VERIFIED | 5 records on 2 Dec, 6 status chips |
| Appointment detail + lifecycle actions | IMPLEMENTED AND VERIFIED | CONFIRMED row offers Daftar masuk / Tidak hadir / Batal |
| Calendar (week strip + agenda) | IMPLEMENTED AND VERIFIED | 7-day strip, 5 appointments in 4 hour groups |
| Dentist management | IMPLEMENTED AND VERIFIED | list, toggle, edit sheet, create |
| Chair management | IMPLEMENTED AND VERIFIED | rename Kerusi 2 → 2B → back, toggle off/on |
| Service management | IMPLEMENTED AND VERIFIED | list 11, create `TEST_UJI`, deactivate, validation 400 |
| Analytics | IMPLEMENTED AND VERIFIED | 26 total / 1 completed / 8 cancelled / 0 no-show |
| Settings | PARTIALLY IMPLEMENTED | read-only session + configuration counts; operating hours are not editable |
| Staff-assisted booking | **NOT IMPLEMENTED** | staff can manage, not create, appointments |
| Reschedule from staff UI | **NOT IMPLEMENTED** | API supports it; the button is not exposed |
| Dentist working-hours editor | **NOT IMPLEMENTED** | `working_hours_json` is editable only as raw text |
| Chair/dentist downtime (Blocks) | **NOT IMPLEMENTED** | table exists, no UI, not enforced by availability |

## 5. Components reused rather than rebuilt

- The whole booking engine, availability calculation and appointment lifecycle (`DENTAL_02/03/04`).
- `DENTAL_05` for dashboard, list and analytics — no second analytics implementation.
- `css/tokens.css`, `app.css`, `premium.css` and `shell.css` — the staff app is the same design
  system in a second shell, not a second theme.

## 6. Risks recorded before implementation

| Risk | Mitigation |
|---|---|
| Writing to live config tables | updates are reverted immediately after verification (chair name), and the one insert is inactive |
| Double data loads on route change | request tokens added per screen |
| Staff metrics leaking before login | login is a separate route; the shell renders nothing until `catalogue` returns 200 |
| Concurrent booking | unchanged and still unproven — see the test report |
