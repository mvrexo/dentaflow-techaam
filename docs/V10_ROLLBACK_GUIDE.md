# V10 Rollback Guide

## Frontend

Archive: `techaam-dental-backups\techaam-dental_20261201_0847_pre-v10-complete-operations.zip`
(91 files, 24.12 MB, captured before any V10 write).

Reverting only the booking module: restore `staff.html`, `js/staff-app.js` and `js/api.js` from the
archive. Nothing else changed.

## Backend

- `DENTAL_08_Maintenance` (`pYCGKttaAZ9RyQYV`): unpublish (or archive) — it is a one-off cleanup tool
  and is not used by the app.
- No other workflow was modified.

## Data

- The six empty patient rows are gone; they cannot be restored (they carried no information).
- Test bookings created in V10: `DF-MX3ZES8K4CP` (cancelled), `DF-MX3ZHUO5JZD` (confirmed 6 Dec).
  Delete only if you do not want the demo data.

## Verify

1. `http://localhost:8789/staff.html` → dashboard without the "+ Tempahan Baharu" button after rollback.
2. `curl -X POST .../purge-empty-patient` → 404 after unpublishing DENTAL_08.
