# IMPLEMENTATION TASK REGISTER

Updated: 2026-12-01 09:23

| ID | Module | Pri | Depends | Impl | Test | Next action |
|---|---|---|---|---|---|---|
| T-01 | Blocks write API | P0 | — | **VERIFIED** | **PASS** | done — `prm1rw1SdJqekEXW`; see K-08 for full-day edge |
| T-02 | Dentist leave UI | P0 | T-01 ✅ | **VERIFIED** | **PASS** (UI create, conflict, deactivate, availability 0) | next: link from dashboard |
| T-03 | Chair downtime UI | P0 | T-01 ✅ | **VERIFIED** | **PASS** (1 chair -> fallback, all 3 -> 0, release -> 60) | next: maintenance history filter |
| T-04 | Clinic settings API + UI | P1 | T-01 | PENDING | NOT TESTED | allowlist, strict allowlist read/write |
| T-05 | DENTAL_03 validation reuse | P0 | T-01 ✅ | **VERIFIED** | **PASS** (4 negative tests) | done — same block scope, midnight-safe minutes |
| T-06 | Reschedule UI click-path | P0 | — | **VERIFIED** | **PASS** (full browser path, old cancelled + new confirmed) | done |
| T-07 | Working hours UI save | P1 | — | **VERIFIED** | **PASS** (save, persistence, availability effect, restore) | done |
| T-08 | Record classification | P2 | — | **VERIFIED** | **PASS** (7 TEST / 36 UNKNOWN; filter + classify API) | done — `DENTAL_11_Classify` |
| T-09 | Concurrency protection | P0 | — | PARTIAL | **PASS** same-slot + overlapping interval (optimistic guard) | remaining: registration + reschedule races |
| T-10 | Production authentication | P0 | — | PENDING | NOT TESTED | staff accounts + CSRF |
| T-11 | Analytics classification filter | P2 | T-08 ✅ | **VERIFIED** | **PASS** (ALL = TEST+OPERATIONAL+UNKNOWN; UI chips) | done |
| T-12 | Reminder automation (dry-run) | P3 | — | PENDING | NOT TESTED | no external delivery |

Statuses: PENDING / IN_PROGRESS / IMPLEMENTED / VERIFIED / FAILED / BLOCKED.
