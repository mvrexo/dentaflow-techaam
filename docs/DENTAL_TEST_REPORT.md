# DentaFlow — Pre-Deployment Test Report

**Project:** TECHaAM × DentaFlow (Smart Dental Clinic Booking System)
**Stage:** Local MVP — USER_TEST mode
**Deployment:** ON HOLD (no public hosting, no live notifications)
**Date of record:** 30 November 2026
**Instance:** `https://n8n.demoappchat.com` · project `CYJsf9eXflHavOkD`

All results below are from actual executions. Nothing in this report is simulated output.

---

## 1. Backend workflows

| ID | Workflow | Nodes | Status | Endpoint |
|---|---|---|---|---|
| `APGYvJibErDHTPtj` | DENTAL_00_Catalogue_Health | 7 | published | `/dental/health`, `/dental/services`, `/dental/dentists` |
| `v0FrQJu1oyCQv84L` | DENTAL_02_Availability | 8 | published | `/dental/availability` |
| `f4bige0JGgIi1R4l` | DENTAL_03_Create_Appointment | 12 | published | `POST /dental/appointments` |
| `YNm7wuESTJzXcIhB` | DENTAL_04_Appointment_Management | 19 | published | `GET /dental/appointments`, `POST /dental/appointments/action` |
| `GtRV3UPt2yywmQtd` | DENTAL_05_Staff | 16 | published | `/dental/staff/appointments`, `/dental/staff/dashboard`, `/dental/staff/analytics` |

CORS is restricted to `http://localhost:8789` and `http://127.0.0.1:8789`. No wildcard origin.

---

## 2. Booking engine tests

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC07 | Availability for 1 Dec 2026, SCALING | slot list with chair + dentist | 68 slots returned, 20-minute grid from 09:00 | PASS |
| TC08 | Book SCALING 3 Dec 10:00 · DEN-HAKIM | 201 + reference | `201 DF-MX3898IX5QO` · Kerusi 1 | PASS |
| TC11 | End time = start + duration snapshot | 10:00 → 10:30 | `end_at` 10:30, `duration_minutes_snapshot` 30 | PASS |
| TC12 | Same dentist, same slot again | conflict | `409 SLOT_TAKEN` | PASS |
| TC13 | Second dentist, same time | allocated to another chair | `201 DF-MX389993RIP` · Kerusi 2 | PASS |
| TC17 | Buffer respected (10:30 after 10:00 + 10 min buffer) | rejected | `409 SLOT_TAKEN` | PASS |
| TC11b | FILLING 4 Dec 09:30 · auto-assign dentist | 45-min appointment | `201 DF-MX389A6XQ6U` · Aisyah · Kerusi 1 | PASS |
| TC19 | Duplicate submission with same idempotency key | single record | 1 record returned, no duplicate | PASS |
| TC01 | Patient booking via real UI | booking reference shown | `DF-MX38G1LANGL` · Dr. Aisyah Rahman · Kerusi 1 · 09:05–09:35 | PASS |
| — | Confirmed row exists in `DENTAL_Appointments` | record present | read back via `GET /dental/appointments` | PASS |

## 3. Appointment management tests

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC20 | CONFIRM from `PENDING_CONFIRMATION` | `CONFIRMED` | `200 CONFIRMED` | PASS |
| TC24 | CONFIRM again from `CONFIRMED` | invalid transition | `409 INVALID_TRANSITION` | PASS |
| TC21 | RESCHEDULE to a free slot | new reference, old released | `200` new ref created, old row `CANCELLED` / `RESCHEDULED` | PASS |
| TC22 | Reschedule failure path keeps original | original intact | original still active when target slot rejected | PASS |
| TC23 | CANCEL → slot re-offered by availability | slot free again | availability includes the released slot | PASS |
| TC25 | Patient lookup with wrong token | denied | `403 FORBIDDEN` | PASS |
| TC25b | Staff action without `X-TECHAAM-KEY` | denied | `403` | PASS |
| — | CHECK_IN → START → COMPLETE | lifecycle enforced | `CHECKED_IN` → `IN_PROGRESS` → `COMPLETED` | PASS |

## 4. Staff API tests

| Scenario | Expected | Actual | Status |
|---|---|---|---|
| `GET /staff/appointments` without key | 401 | HTTP 401 `UNAUTHORIZED` | PASS |
| `GET /staff/appointments?date_from=2026-12-01&date_to=2026-12-31` | list | `count` returned with service, dentist, chair, status | PASS |
| `GET /staff/dashboard?date=2026-12-02` | counts + utilisation | `counts` object, `chairs_active` 2, `booked_minutes`, `utilisation_percent` | PASS |
| `GET /staff/analytics?date_from&date_to` | totals, by_service, by_dentist, by_hour | all four blocks returned, no-show rate with documented denominator | PASS |

## 5. Frontend tests (browser, real API)

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC01 | `index.html` loads on `http://localhost:8789` | catalogue from backend | 10 services, 2 dentists rendered from API | PASS |
| TC03 | Service catalogue not hardcoded | driven by `/dental/services` | rendered 10 cards, count label `10 servis aktif` | PASS |
| TC05 | Dentist list | 2 dentists + "Mana-mana" | rendered | PASS |
| TC06 | Availability tile | live count | `68` on selected date | PASS |
| TC08 | Booking form → backend | reference + ticket | ticket block with `DF-MX38G1LANGL`, link to patient page | PASS |
| TC09 | Persistence | record readable after reload | `GET /dental/appointments` returns the row | PASS |
| TC25 | Patient page without token | no data exposed | page shows form only, no appointment detail | PASS |
| — | Patient page with ref + token | authorised detail | `DF-MX38J1SEZOK` · Disahkan · 6 field rows · reschedule/cancel actions | PASS |
| TC35 | Mobile 430px, booking page | no horizontal overflow | `scrollWidth 430` = `clientWidth 430` | PASS |
| TC35b | Mobile 430px, patient page | no horizontal overflow | `430` = `430` | PASS |
| TC37 | Desktop 1440px staff dashboard | KPIs + rows from backend | 2 Dec: 3 rows, `kpiTotal 3`, ring %, week grid populated | PASS |
| TC38 | Backend offline | clear error, no fake data | `ApiError` code surfaced in the notice area, list empty | PASS |

## 6. Known issues and limitations

1. **Concurrency is not proven atomic.** Bookings are validated then written inside one workflow run; sequential tests never produced an overlap, but a genuinely simultaneous double-submit has not been stress-tested. n8n Data Tables offer no unique constraint or transaction, so this remains a documented limitation for production.
2. **Test residue in the database.** Six cancelled records remain from an earlier date-comparison bug (2 Dec bookings incorrectly rejected, then re-run). They are marked `CANCELLED` and inflate the "cancelled" analytics count. No delete endpoint exists yet.
3. **Shared staff key.** One key for all staff, stored in `sessionStorage`. Prototype-only; individual accounts are required before live clinic use.
4. **Week grid** shows active appointment counts per weekday; it is not a per-hour calendar yet (Phase 8.13 daily/weekly calendar with dentist and chair filters is not built).
5. **Reminders, waitlist, recall** are designed but not implemented. No message has ever been sent.
6. **Notifications** are not connected to any provider; nothing can leave the system.

## 7. Verdict

Core booking, conflict prevention (sequential), appointment lifecycle, persistence, staff dashboard and patient self-service all execute against real Data Tables.

**LOCAL DENTAL BOOKING MVP: functional for demonstration. Production readiness: not established.**
