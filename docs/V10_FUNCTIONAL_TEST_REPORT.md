# V10 Functional Test Report (partial scope)

**Result: 16 PASS · 0 FAIL · 0 BLOCKED · 9 NOT TESTED.**

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| T01 | Backup before changes | archive exists | 91 files, 24.12 MB | PASS |
| T02 | Remove empty patient rows | only 6 removed | rows 2–7 deleted, 1/8/9 refused | PASS |
| T03 | Invalid registration creates no row | no insert | error path returns 400 before any write (V9 fix) | PASS |
| T04 | Staff booking entry | button opens flow | `+ Tempahan Baharu` → `#/booking/patient` | PASS |
| T05 | Patient selection | 3 patients listed | 3 rows, select → slot screen | PASS |
| T06 | Service/dentist/date/slot | live data | 10 services, 7 days, 24 slot buttons | PASS |
| T07 | Slot refresh on date change | new availability | 60 → 43 slots when switching 1 Dec → 5 Dec | PASS |
| T08 | Staff booking submit | appointment created | `DF-MX3ZES8K4CP` | PASS |
| T09 | Staff booking appears in list | row visible | 2 records on 5 Dec including the new one | PASS |
| T10 | Reschedule entry | opens in reschedule mode | "Jadual semula DF-MX3BC24VP5V" rendered | PASS |
| T11 | Reschedule backend | old cancelled + new ref | `DF-MX3ZES8K4CP` → CANCELLED, `DF-MX3ZHUO5JZD` CONFIRMED | PASS |
| T12 | Patient history reflects change | new appointment under patient | `PT-YPHZTRFX` has the new record | PASS |
| T13 | Existing patient flow unaffected | booking still works | catalogue 10 services, slots load | PASS |
| T14 | Gateway session | keyless | `POST /local/session` → authenticated | PASS |
| T15 | JS integrity | no syntax errors | `node --check` on 4 files | PASS |
| T16 | Layout | no overflow | shell 460px desktop, 390px mobile | PASS |
| T17 | Reschedule UI click-path after fix | success screen | not re-driven end-to-end after the gateway fix | NOT TESTED |
| T18 | Dentist working hours | affects availability | module not built | NOT TESTED |
| T19 | Chair downtime | blocks slots | module not built | NOT TESTED |
| T20 | Clinic settings | change behaviour | module not built | NOT TESTED |
| T21 | Validation of invalid patient in staff flow | inline error | code path exists, not exercised | NOT TESTED |
| T22 | Concurrent staff + patient booking | no overlap | not tested | NOT TESTED |
| T23 | Analytics after new booking | counts include it | not re-checked this pass | NOT TESTED |
| T24 | Calendar shows new booking | row on 5/6 Dec | not re-checked this pass | NOT TESTED |
| T25 | Reduced motion / keyboard | respected | not re-run | NOT TESTED |

## Known gap found and fixed during testing

`DentalAPI.action()` bypassed the local gateway, so every staff lifecycle/reschedule call went to n8n
without a key and was rejected. Fixed; the fix is what made T11 pass.
