# V9 — Patient Database Schema

Table: `DENTAL_Patients` (`bY5aj94Op8y1KkiP`)

| Column | Type | Notes |
|---|---|---|
| patient_id | string | internal id, `PT-XXXXXXXX`, generated server-side (8 chars from a 32-char alphabet) |
| patient_reference | string | set equal to `patient_id`; appointments store this |
| full_name | string | **new** — 2…120 chars, letters required, whitespace collapsed |
| identification_lookup | string | **new** — HMAC-SHA256(IC digits, `patient_hash_secret`). Used only for duplicate lookup |
| identification_masked | string | **new** — `******-**-5568`, safe to display |
| phone_number | string | **new** — normalised `+60XXXXXXXXX` |
| notification_consent | boolean | false by default; nothing sends messages |
| preferred_channel | string | empty; unused |
| record_source | string | `USER_TEST` for records created through the UI |
| created_at / updated_at | string | ISO timestamps |

## Why no full IC column

Storing the raw number would create a plaintext national-id database on a shared n8n instance. The
gateway and the workflow both avoid it:

1. the browser never receives the full number back,
2. the workflow keeps only the HMAC + mask,
3. the HMAC secret lives in `TECHaAM_Settings` and is readable only by the workflow.

**Limitation:** anyone with n8n admin access can read the secret and brute-force a 12-digit space.
That is acceptable for fictional test data and **not** acceptable for real patients — a KMS/HSM or a
PostgreSQL instance with column encryption is required before production.

## Relationship

`DENTAL_Appointments.patient_reference` = `DENTAL_Patients.patient_id` (one patient → many appointments).
Old appointments keep `P001`-style references and resolve to "Maklumat belum tersedia"; nothing was
back-filled or invented.

## Indexes / constraints

None available in n8n Data Tables — duplicate prevention is a lookup on `identification_lookup` inside
the workflow, not a database unique constraint. Concurrent identical registrations could create two
rows; this is disclosed, not hidden.
