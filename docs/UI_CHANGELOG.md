# UI Changelog — V6 Premium 3D Glassmorphism

## Added

- `css/premium.css` — the complete visual layer (design tokens, ambient background, glass material,
  typography, hero, tiles, service cards, calendar, slots, dentist pickers, summary, inputs, buttons,
  chips, staff dashboard, bottom navigation, motion, reduced-motion, mobile tuning).
- `docs/ui-redesign/before/` — 5 screenshots of the pre-redesign build.
- `docs/ui-redesign/after/` — 7 screenshots of the redesigned build.
- `docs/UI_REDESIGN_REPORT.md`, `docs/UI_REGRESSION_TEST_REPORT.md`, `docs/UI_CHANGELOG.md`,
  `docs/UI_ROLLBACK_GUIDE.md`.

## HTML

| Page | Line added |
|---|---|
| `index.html` | `<link rel="stylesheet" href="css/premium.css" />` after `app.css` |
| `staff.html` | same |
| `appointments.html` | same |

No element was added, removed, renamed or re-ordered. No `id`, class or `data-*` attribute changed.

## CSS

- New file only. `tokens.css` and `app.css` are untouched apart from the earlier service-card density
  pass from the previous build. Tokens are *re-pointed* in `premium.css` — the legacy variable names
  (`--teal`, `--ink`, `--r-lg`, …) still exist and now resolve to the new values.
- No `!important` except the input radius/border/background normalisation, which exists to beat the
  inline styles written into `index.html`'s summary form.

## JavaScript

**Zero changes.** `js/api.js`, `js/booking.js`, `js/appointments.js`, `js/staff.js` are byte-identical
to the build they were tested against. `node --check` passes on all four.

Known dead file: `js/mock.js` (prototype-era fixture generator) — untouched, unreferenced by any page.

## Assets

No new images, no fonts, no icon files. The hero tooth is the existing inline SVG, restyled with a
glass disc, drop shadows and a 7-second float.

## Backend

| Item | Count |
|---|---|
| Workflows created | 0 |
| Workflows modified | 0 |
| Webhooks changed | 0 |
| API contracts changed | 0 |
| Data Table schema changes | 0 |
| Existing records deleted | 0 |

Two isolated test appointments were created by the regression run (see the test report) — the only
data writes of this task.
