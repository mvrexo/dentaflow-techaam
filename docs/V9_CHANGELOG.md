# V9 Changelog

## New files

| Path | Purpose |
|---|---|
| `serve.py` | loopback local server + gateway (session, key injection, static files) |
| `.local-secrets.json` | staff key for local testing (**never served**, never in git) |
| `docs/v9-patient-registration/` | 9 screenshots |

## Changed

| File | Change |
|---|---|
| `index.html` | details screen rebuilt: Maklumat Pesakit + 3 fields with icons; review gained Pesakit / No. KP rows |
| `js/booking.js` | patient form state + validation, `registerPatient` before booking, masked summary, patient name on the ticket |
| `js/app.js` | details/review guards use the form check instead of `refInput` |
| `js/api.js` | `registerPatient`, `staffPatients`, `patientProfile`, `session/startSession/endSession`, `setLocalMode`; staff calls route through the gateway when local |
| `js/staff-app.js` | keyless boot, patient directory + profile screens, detail enrichment, nav mapping |
| `staff.html` | login simplified (no key field), patient screens, "Pesakit" tile |
| `css/shell.css` | input icon wrapper, field messages, privacy note |

## Backend

| Item | Detail |
|---|---|
| New workflow | `DENTAL_07_Patient` · `5jcLjiOlSeevHR4Z` · published |
| New columns | `DENTAL_Patients`: full_name, identification_lookup, identification_masked, phone_number |
| New setting | `TECHAAM_Settings`: `patient_hash_secret` |
| Existing workflows modified | **0** |
| Records deleted | **0** |

## Data written during testing

| Item | Detail |
|---|---|
| Patient | `PT-LKTLTTCX` (Nur Aisyah Binti Rahman, fake IC ending 5566) |
| Patient | `PT-BM5TAFUZ` (Siti Nurhaliza Binti Ahmad, fake IC ending 7788) |
| Appointment | `DF-MX3D0ZIUAG5` (1 Dec 09:05, Scaling, Dr. Hakim, Kerusi 2) linked to `PT-BM5TAFUZ` |

All identifiers are fictional.
