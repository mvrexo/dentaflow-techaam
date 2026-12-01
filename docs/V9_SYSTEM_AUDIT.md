# V9 — System Audit (and API deltas)

**Date:** 30 November 2026 · **Scope:** keyless local access, patient registration, staff patient module.

## 1. What existed before V9

| Area | State found |
|---|---|
| Patient app | V7 shell, 7 screens, booking engine on n8n |
| Staff app | V8 mobile shell, dashboard / appointments / calendar / dentists / chairs / services / analytics |
| Staff auth | Shared key typed into a login field, stored in `sessionStorage`, sent as `X-TECHAAM-KEY` from the browser |
| Doctor app | **Does not exist** — no `doctor.html`, no dentist session. Reported, not invented |
| Patient table | `DENTAL_Patients` with only `patient_id, patient_reference, notification_consent, preferred_channel, record_source, created_at, updated_at` |
| Patient identity | A free-text `patient_reference` typed by the patient (P001, P002 …) |

## 2. Problems confirmed

1. The staff key was typed on every fresh session and lived in browser storage — the exact thing V9 removes.
2. The browser had to hold the key to call staff endpoints.
3. Bookings only carried an arbitrary reference string; there was no name, no contact, no patient entity to join to.
4. Appointment detail could only show `P001`, never a person.

## 3. What V9 changed

| Change | Type |
|---|---|
| `serve.py` local gateway (loopback + HttpOnly session + server-side key) | new file |
| `DENTAL_Patients` extended with `full_name`, `identification_lookup`, `identification_masked`, `phone_number` | additive columns |
| `TECHAAM_Settings` row `patient_hash_secret` | new row (server-side only) |
| `DENTAL_07_Patient` workflow (`5jcLjiOlSeevHR4Z`) | new workflow |
| Booking details screen: 3 fields, auto patient id, masked review/ticket | frontend |
| Staff: patient directory + profile + name in appointment detail | frontend |

## 4. API surface after V9

Existing endpoints unchanged (see `V8_API_DOCUMENTATION.md`). Added:

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/dental/patients/register` | public | validate + upsert patient, returns `patient_id`, name, masked IC/phone |
| GET | `/dental/staff/patients?q=` | staff key | directory, search by name / id / booking reference |
| GET | `/dental/staff/patients/profile?patient_id=` | staff key | patient + upcoming / completed / cancelled history |

Gateway (browser-facing, loopback only): `GET|POST|DELETE /local/session`, `GET /local/staff/<path>`, `POST /local/action`.

## 5. Deliberate omissions

- The full IC number is **never stored**: only an HMAC-SHA256 lookup value and a masked form (`******-**-5568`).
- No public patient search by IC; registration answers identically for new and existing patients.
- No doctor portal invented.

## 6. Still missing (tracked, unchanged)

Staff-assisted booking · staff reschedule UI · dentist working-hours editor · chair downtime · editable clinic settings · proven concurrency · test/operational record separation.
