# V9 Rollback Guide

## 1. Fastest: frontend only

Archive: `techaam-dental-backups\techaam-dental_20261130_2219_pre-v9-patient-registration.zip`
(72 files, 19.33 MB).

1. Stop the server (Ctrl+C).
2. Rename `techaam-dental` → `techaam-dental.v9`.
3. Extract the zip as `techaam-dental`.
4. `python -m http.server 8789` (the V8 static server).

This restores key entry and the single patient-reference field. Patient records created in V9 stay in
`DENTAL_Patients` — harmless, ignored by the old UI.

## 2. Keep V9 UI, drop the gateway

Not recommended: the staff app expects `/local/*`. Only do this if you also revert `js/api.js` and
`js/staff-app.js` from the archive.

## 3. Backend

- `DENTAL_07_Patient` (`5jcLjiOlSeevHR4Z`): unpublish to disable registration and the patient directory.
- The four `DENTAL_Patients` columns are additive; leaving them costs nothing (empty for old rows).
- `TECHAAM_Settings.patient_hash_secret`: leave it or delete the row. Deleting it breaks duplicate
  lookup for future registrations but does not affect existing rows.

## 4. Data

Delete `PT-LKTLTTCX`, `PT-BM5TAFUZ` and appointment `DF-MX3D0ZIUAG5` only if you no longer want the
demo data. Nothing else was written.

## 5. Verify a rollback

1. `http://localhost:8789/staff.html` → key field visible, app works as in V8.
2. `http://localhost:8789/index.html` → details screen asks for a single patient reference.
3. `curl -s -o /dev/null -w "%{http_code}" http://localhost:8789/local/session` → `404` (static server).
