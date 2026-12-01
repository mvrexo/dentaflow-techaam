# V7 Rollback Guide

Two ways back to the V6 long-page frontend. Neither touches n8n, the Data Tables or any record.

## Option A — restore the archive (recommended)

```
C:\Users\SAYA\OneDrive\Desktop\techaam-dental-backups\techaam-dental_20261130_2124_pre-v7-mobile-navigation.zip
```

35 files, 7.48 MB, captured immediately before the first V7 file was written. It contains HTML, CSS,
JS, docs and screenshots — no credentials, tokens or patient data.

1. Stop the server (`Ctrl+C` where `python -m http.server 8789` runs).
2. Rename the current folder to `techaam-dental.v7`.
3. Extract the zip as `techaam-dental`.
4. Restart and open `http://localhost:8789/index.html`.

The result is the V6 glass dashboard with the single scrolling booking page.

## Option B — revert three files by hand

| File | Action |
|---|---|
| `index.html` | restore the V6 version from the archive |
| `css/shell.css` | delete |
| `js/app.js` | delete, and remove `<script src="js/app.js"></script>` from `index.html` |

`js/booking.js` in the archive is the pre-V7 copy: it still contains the `scrollIntoView` call and the
automatic Scaling preselection, so it only behaves correctly with the V6 markup. Restore it together
with `index.html`, not on its own.

`appointments.html` may keep its 460px width — that change is cosmetic and independent of the router.

## What a rollback does not change

- Five n8n workflows and their activation state.
- Webhook paths and payload contracts.
- `DENTAL_*` Data Tables and every appointment, including the test records created during V7
  (`DF-MX3AZWT980J`, `DF-MX3B1E8INLX`, `DF-MX3B5OV0KDN`, `DF-MX3B6PN0YDJ`, `DF-MX3BC24VP5V`).
- The staff key stored in that browser's `sessionStorage`.

## Verifying the rollback

1. `http://localhost:8789/index.html` — the page should scroll from hero to calendar in one document, with a sidebar on desktop.
2. `window.location.hash` should be empty (no `#/home`).
3. Pressing "Mula tempah" scrolls instead of changing screens — that confirms V6 is back.
4. `http://localhost:8789/staff.html` behaves identically in both versions.
