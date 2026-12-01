# RELEASE CHECKLIST — DENTAFLOW V1.0 RC

Updated: 2026-12-01 09:23

Every line must be PASS before the package can be labelled a Release Candidate.

| # | Requirement | State |
|---|---|---|
| 1 | Blocks write API functional | FAIL (K-01) |
| 2 | Dentist leave implemented and tested | NOT STARTED |
| 3 | Chair downtime implemented and tested | NOT STARTED |
| 4 | Clinic settings editable and enforced | NOT STARTED |
| 5 | DENTAL_03 re-validates hours/blocks/leave | NOT VERIFIED |
| 6 | Reschedule UI click-path verified | NOT TESTED |
| 7 | Working-hours UI save verified | NOT TESTED |
| 8 | Concurrency protection implemented and proven | **FAIL** — double reschedule made 2 appointments; 5 duplicate patients on concurrent registration |
| 9 | Production staff authentication | **PASS 2026-12-01 09:52** — accounts, roles, CSRF, rate limit, audit |
| 10 | CSRF + session hardening | **PASS** — token required on writes, rotation, single session, expiry |
| 11 | Audit trail | **PARTIAL** — JSONL for auth/authz/writes; not tamper-evident |
| 12 | Record classification | NOT STARTED |
| 13 | Analytics filter by classification | NOT STARTED |
| 14 | Full regression suite recorded | PARTIAL (16 PASS, 9 NOT TESTED) |
| 15 | Screenshot set for all screens | PARTIAL (patient + staff + booking + hours) |
| 16 | Manual set (patient/staff/admin) | NOT STARTED |
| 17 | Production config + `.env.example` | PARTIAL — `.env.example` written; env isolation unresolved |
| 18 | Sanitised release package + manifest + checksum | NOT STARTED |

## Verdict

**NOT a Release Candidate.** Core scheduling modules and all security/concurrency gates are outstanding.
