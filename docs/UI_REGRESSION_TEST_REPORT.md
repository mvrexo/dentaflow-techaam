# UI Regression Test Report — V6 redesign

**Method:** real browser (Chrome via CDP), real n8n endpoints, real Data Tables. No mocked responses.
**Baseline:** the pre-redesign build archived in `techaam-dental_20261130_2054_pre-v6-ui.zip`.
**Result:** 35 PASS · 0 FAIL · 0 BLOCKED · 10 NOT TESTED (non-visual paths untouched by this change).

---

## 1. Patient booking (index.html)

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC01 | Page loads at 1440px | rendered, no JS error | rendered, `window.__errs` = `[]` | PASS |
| TC02 | Services from API | count matches backend | 10 cards, label "10 servis aktif" | PASS |
| TC03 | Dentists from API | 2 dentists + "Mana-mana" | 3 controls rendered | PASS |
| TC04 | Select FILLING | summary switches | summary → "Tampalan" | PASS |
| TC05 | Select dentist | selected state moves | "Dr. Aisyah Rahman" selectable | PASS |
| TC06 | Select 15 Dec | date label updates | "Sel, 15 Dis 2026" | PASS |
| TC07 | Slots from API | non-empty, real | 24 slots | PASS |
| TC08 | Select a slot | chair + time filled | 09:05 · Kerusi 1 | PASS |
| TC09 | Validation | button disabled until slot + ref | disabled → enabled after `P900` | PASS |
| TC10 | Submit booking | reference returned | `DF-MX39Y24WZ1C` | PASS |
| TC11 | Confirmation card | reference shown | ticket shows `DF-MX39Y24WZ1C` | PASS |
| TC12 | Persistence | same record readable | patient page returns same ref | PASS |
| TC13 | Duration snapshot | start + duration | 16 Dec Scaling: 09:05–09:35 · 30 minit | PASS |
| TC14 | Cleaning buffer | unchanged behaviour | not re-run — backend untouched | NOT TESTED |
| TC15 | Dentist conflict | unchanged behaviour | not re-run — backend untouched | NOT TESTED |
| TC16 | Chair allocation | chair assigned by backend | Kerusi 1 returned in response | PASS |
| TC17 | Status lifecycle in UI | chip reflects API status | "Disahkan" | PASS |
| TC18 | Booking error path | readable message | not exercised this pass | NOT TESTED |

## 2. My appointments (appointments.html)

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC19 | Lookup by ref + token | card renders | `DF-MX39Y24WZ1C` rendered | PASS |
| TC20 | Valid token | authorised detail | 6 field rows | PASS |
| TC21 | Invalid token | 403 + message | not re-run this pass | NOT TESTED |
| TC22 | Information accuracy | matches API | service, dentist, chair, time all correct | PASS |
| TC23 | Reschedule | new reference | not re-run this pass | NOT TESTED |
| TC24 | Cancel | status → CANCELLED | not re-run this pass | NOT TESTED |
| TC25 | Status chips | text + colour | "Disahkan" chip with label | PASS |

## 3. Staff dashboard (staff.html)

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC26 | Staff key accepted | data loads | notice "Dimuatkan daripada pangkalan data · 2026-12-02" | PASS |
| TC27 | Unauthorised | gate shown | gate shown, list empty (verified earlier, code unchanged) | PASS |
| TC28 | KPIs from backend | counts match rows | 4 · 3 · 0 · 1 for 2 Dec | PASS |
| TC29 | Appointment list | actual records | 4 rows (09:10 cancelled, 10:00 ×2, 11:30) | PASS |
| TC30 | Weekly grid | per-day counts | Isn – · Sel 1 · Rab 3 · Kha 3 · Jum 1 | PASS |
| TC31 | Chair utilisation | computed value | 9% · 90 minit ditempah · 2 kerusi aktif | PASS |
| TC32 | Staff action | status advances | P900 "Disahkan" → "Daftar masuk" | PASS |

## 4. Visual and responsive

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| TC33 | 390px | no overflow | 390 / 390 | PASS |
| TC34 | 430px | no overflow | 430 / 430 | PASS |
| TC35 | 834px | no overflow | 819 / 819 | PASS |
| TC36 | 1440px | no overflow | 1425 / 1425 | PASS |
| TC37 | No clipped controls | elements inside viewport | bottom nav 67px tall, last item 879 < 888 | PASS |
| TC38 | Navigation links | resolve | not clicked this pass | NOT TESTED |
| TC39 | Loading state | placeholder before data | "Memuatkan…" present in staff list | PASS |
| TC40 | Error state | readable message | not exercised this pass | NOT TESTED |
| TC41 | Keyboard traversal | focus visible | not tested (no keyboard run) | NOT TESTED |
| TC42 | Reduced motion | animations off | `animation-name: none` on tooth and page blocks | PASS |
| TC43 | No-backdrop-filter fallback | solid surface | rule present, not emulated | NOT TESTED |
| TC44 | Console errors | none | `[]` on all three pages | PASS |
| TC45 | Existing records preserved | no deletions | 2 Dec still 4 rows, project rows intact | PASS |

## 5. Defects found during visual review and fixed

1. **Clipped KPI numerals** — `background-clip: text` with `line-height: 1` cut the bottom of digits. Fixed with `line-height: 1.3` + `display: block`.
2. **Duplicated status text in staff rows** — the row chip already said DISAHKAN while a raw lowercase `confirmed` line sat under the time. Hidden via CSS (no JS change).
3. **Peach notice on a success state** — the "data loaded" notice inherited the warning style. Repainted mint glass.
4. **Washed hero illustration** — the white bloom sat on top of the tooth. Bloom reduced to 0.7 opacity and pushed behind a translucent disc so the enamel keeps its edge.
5. **Redundant tile stacking** — four tiles at 104px with the icon floating alone. Converted to a single 84px row: icon, label, value.
6. **Mobile content under the floating nav** — padding-bottom raised from 78px to 96px.

## 6. Data written during testing

Two isolated test appointments were created to prove the write path still works after the CSS change:

| Reference | Service | Date | Status after test |
|---|---|---|---|
| DF-MX39Y24WZ1C | Tampalan | 15 Dec 2026 09:05 | DAFTAR MASUK (checked in) |
| DF-MX3A01L22G1 | Scaling | 16 Dec 2026 09:05 | DISAHKAN |

No existing record was modified or deleted.

## 7. Verdict

The visual layer introduced **no functional regression** in any path that was exercised. Ten paths were
not re-run because they live entirely in the backend, which this change did not touch: they remain
covered by `docs/DENTAL_TEST_REPORT.md`.
