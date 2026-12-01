# V8 Rollback Guide

Three layers can be rolled back independently. None of them touches appointment records.

## 1. Frontend → back to V7

Archive: `Desktop\techaam-dental-backups\techaam-dental_20261130_2157_pre-v8-complete-system.zip`
(52 files, 12.92 MB, captured before the first V8 write).

```
1. Ctrl+C the local server
2. rename techaam-dental → techaam-dental.v8
3. extract the zip as techaam-dental
4. python -m http.server 8789
```

That restores the V7 patient app **and** the old desktop `staff.html`. To keep V8's patient app but
revert only the staff page:

```
delete  staff.html, css/staff.css, js/staff-app.js
restore staff.html + js/staff.js from the archive
remove the +2 methods from js/api.js (catalogue, saveCatalogue)   ← optional, harmless if left
```

## 2. Backend → remove the new workflow

`DENTAL_06_Admin` (`EZOg3wS6XcWOZ0aj`) is the only addition.

1. In n8n, open the workflow and **unpublish** it. The two catalogue webhooks stop answering; the
   five original workflows are unaffected.
2. Archive it when you are sure no client calls it. Do not delete before the V8 frontend is gone —
   the staff page needs it.

Nothing else to undo: no other workflow was edited, no webhook path changed.

## 3. Data → the two configuration writes made during testing

| Row | Change | How to undo |
|---|---|---|
| `DENTAL_Resources` / `CHAIR-2` | renamed to "Kerusi 2B" then **already reverted** to "Kerusi 2" | nothing to do |
| `DENTAL_Services` / `SVC-TEST_UJI` | inserted during the create test, then deactivated | edit the row in the n8n table UI and delete it, or leave it inactive — it is not bookable |

No appointment, patient, dentist or chair record was deleted or rewritten.

## What a rollback does NOT change

- The five original workflows and their activation state.
- `DENTAL_Appointments` (26 rows) and every booking reference created during V7/V8 testing.
- The staff key in `TECHaAM_Settings` (`staff_api_key`).
- The patient booking engine, availability rules, buffers and chair allocation.

## Verifying a rollback

1. `http://localhost:8789/staff.html` → should show the wide desktop dashboard with the sidebar.
2. `http://localhost:8789/index.html` → patient app unchanged either way, hero tagline stays new.
3. `curl -s -o /dev/null -w "%{http_code}" https://n8n.demoappchat.com/webhook/dental/staff/catalogue`
   → `401` while published, `404` after unpublishing.
