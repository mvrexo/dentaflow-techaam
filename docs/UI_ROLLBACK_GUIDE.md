# UI Rollback Guide — V6 redesign

The redesign is one stylesheet plus three `<link>` lines. Rollback touches no data, no workflow and no
JavaScript.

## Option A — one-line revert (seconds)

Open each of `index.html`, `staff.html`, `appointments.html` and delete:

```html
<link rel="stylesheet" href="css/premium.css" />
```

Reload with cache disabled (`Ctrl+F5`). The previous visual state returns; `css/premium.css` can stay
on disk unused.

## Option B — full restore from archive

```
C:\Users\SAYA\OneDrive\Desktop\techaam-dental-backups\techaam-dental_20261130_2054_pre-v6-ui.zip
```

Contents: 18 files, 3.2 MB, captured immediately before any V6 file was written.

1. Close the local server (`Ctrl+C` in the terminal running `python -m http.server`).
2. Rename the current folder to `techaam-dental.v6` (do not delete it).
3. Extract the zip as `techaam-dental`.
4. Restart from `http://localhost:8789`.

The archive contains **no credentials, no tokens and no patient data** — only HTML, CSS, JS, docs and
the `docs/` screenshots.

## Option C — visual-only reset, keep new screenshots

If only the hero or tile treatment is unwanted, delete the corresponding block in `premium.css`
(each section is headed `/* ===== ... ===== */`). The legacy sheets still style the page underneath,
so a partial deletion degrades gracefully rather than breaking.

## What rollback does NOT affect

- n8n workflows and their activation state.
- Webhook paths and payload contracts.
- Data Tables and every appointment record, including the two regression-test bookings
  `DF-MX39Y24WZ1C` and `DF-MX3A01L22G1`.
- The staff key already stored in `sessionStorage` for that browser session.

## Verifying a rollback

1. `http://localhost:8789/index.html` — hero should be the flat teal gradient, tiles stacked vertically.
2. 10 service cards still render, 68 slots still load (backend untouched).
3. `http://localhost:8789/staff.html` — KPI row unchanged, current date still loads.

If cards render but the hero looks flat, the rollback succeeded: that is exactly the old design.
