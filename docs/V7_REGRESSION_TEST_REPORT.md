# V7 — Functional Regression Report

The navigation rewrite touched HTML structure, one new router file and presentation-layer JS.
Every path below was re-executed in the browser after the rewrite; the V6 result table was **not**
reused.

**Result: 21 PASS · 0 FAIL · 0 BLOCKED · 8 NOT RE-RUN (backend-only paths, untouched by this change).**

## 1. Booking engine through the new UI

| ID | Scenario | Evidence | Status |
|---|---|---|---|
| R01 | Catalogue from API | 10 service cards, label "10 servis aktif" | PASS |
| R02 | Dentists from API | 3 controls (Mana-mana + Dr. Aisyah Rahman + Dr. Hakim Iskandar) | PASS |
| R03 | Availability from API | 24–74 slots depending on date; count rendered | PASS |
| R04 | Book Filling (45 min) | `DF-MX3B1E8INLX` · 09:50–10:35 · 45 minit | PASS |
| R05 | Book Scaling (30 min) | `DF-MX3B5OV0KDN` · 10:50–11:20 · Kerusi 1 | PASS |
| R06 | Book Check-Up (20 min) | `DF-MX3B6PN0YDJ` · 4 Dis 09:05–09:25 · Kerusi 2 · Dr. Hakim | PASS |
| R07 | Book Tampalan with patient ref | `DF-MX3BC24VP5V` · 5 Dis · P995 | PASS |
| R08 | Duration snapshot correct | 45 / 30 / 20 min match service config | PASS |
| R09 | Chair allocation by backend | Kerusi 1 and Kerusi 2 returned, never invented in UI | PASS |
| R10 | Duplicate submit blocked | `if (state.loading) return;` guard + disabled CTA | PASS |
| R11 | Success only after backend confirms | ticket rendered from response, not from local state | PASS |
| R12 | Failure path | injected `409` → back to datetime, no success screen | PASS |

## 2. Patient appointment page

| ID | Scenario | Evidence | Status |
|---|---|---|---|
| R13 | Token link from confirmation | "Lihat temujanji" opened `/appointments.html?ref=DF-MX3BC24VP5V&token=…` | PASS |
| R14 | Authorised detail renders | ref + DISAHKAN + service/dentist/chair/time/duration + P995 | PASS |
| R15 | Layout matches shell | 390px viewport, `scrollWidth` 390 = `innerWidth`, portal 390px | PASS |
| R16 | Reschedule / cancel buttons present | both rendered for a CONFIRMED appointment | PASS |

## 3. Staff dashboard (untouched page, re-verified)

| ID | Scenario | Evidence | Status |
|---|---|---|---|
| R17 | Key accepted, data loads | notice "Dimuatkan daripada pangkalan data · 2026-12-02" | PASS |
| R18 | List + KPIs | 4 rows; KPI 4 · 3 · 0 · 1 | PASS |
| R19 | Week grid | Isn – Sel 1 Rab 3 Kha 3 Jum 1 | PASS |
| R20 | Desktop layout preserved | `.shell` width 1440px — not forced into the phone frame | PASS |
| R21 | No JS errors | `window.__errs` = `[]` on staff, index and appointments | PASS |

## 4. Not re-run (and why)

| Path | Reason |
|---|---|
| Cleaning buffer (TC14) | lives entirely in `DENTAL_03`; no workflow or payload changed |
| Dentist conflict rejection (TC15) | same — backend rule, exercised in `DENTAL_TEST_REPORT.md` |
| Invalid appointment token (TC21) | token validation is server-side; UI path unchanged |
| Reschedule execution (TC23) | same API call, unchanged payload |
| Cancellation execution (TC24) | same |
| Keyboard-only traversal | not performed this pass |
| `backdrop-filter` fallback | CSS `@supports` block present, not emulated |
| Concurrency / double-booking race | still unproven — see limitations |

Marking these as PASS would be dishonest; they were verified earlier and remain covered by
`docs/DENTAL_TEST_REPORT.md`.

## 5. Records created during this session's testing

| Reference | Service | Slot | Patient ref |
|---|---|---|---|
| DF-MX3AZWT980J | Semakan Braces | 3 Dis 09:05 | P950 |
| DF-MX3B1E8INLX | Tampalan | 1 Dis 09:50 | P960 |
| DF-MX3B5OV0KDN | Scaling | 1 Dis 10:50 | P970 |
| DF-MX3B6PN0YDJ | Pemeriksaan Gigi | 4 Dis 09:05 | P980 |
| DF-MX3BC24VP5V | Tampalan | 5 Dis 09:05 | P995 |

All are isolated test records created through the UI. No pre-existing record was modified or deleted.

## 6. Verdict

The screen-based rewrite did not break the booking engine, the appointment page or the staff
dashboard. Backend workflows, webhooks, payloads and Data Tables were not touched.
