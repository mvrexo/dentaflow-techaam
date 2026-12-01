# V8 Changelog

## Backend (additive only)

| Item | Detail |
|---|---|
| New workflow | `DENTAL_06_Admin` · `EZOg3wS6XcWOZ0aj` · 30 nodes · published |
| New endpoints | `GET /dental/staff/catalogue`, `POST /dental/staff/catalogue` |
| Workflows modified | 0 (DENTAL_00, 02, 03, 04, 05 untouched) |
| Database schema changes | 0 |
| Existing records deleted | 0 |
| Rows written | chair rename (reverted), 1 service `TEST_UJI` (left inactive) |

## Frontend

| File | Change |
|---|---|
| `staff.html` | rewritten: mobile app shell, 11 screens, login, bottom nav, edit sheet |
| `css/staff.css` | **new** — KPI grid, rows, week strip, switches, sheet, bars |
| `js/staff-app.js` | **new** — staff router, data binding, catalogue editor |
| `js/api.js` | +2 methods (`catalogue`, `saveCatalogue`); existing methods untouched |
| `index.html` | hero copy replaced with the official tagline and description |
| `css/shell.css`, `premium.css`, `app.css`, `tokens.css` | untouched |
| `js/app.js`, `js/booking.js`, `js/appointments.js` | untouched |
| `js/staff.js` | left on disk, no longer referenced (rollback uses it) |
| `js/mock.js` | still unreferenced dead code |

## Branding

- Tagline: **Tempahan Mudah, Senyuman Indah**
- Description: **Platform pengurusan pergigian digital yang memudahkan urusan pesakit dan klinik secara pintar, cekap dan sistematik**

Both rendered on the patient Home hero. Product name and attribution unchanged
(DentaFlow · by TECHaAM).

## Staff modules — final state

| Module | State |
|---|---|
| Utama (dashboard) | working, live data, date stepper |
| Temujanji (list, filters, search) | working |
| Butiran temujanji + lifecycle actions | working |
| Kalendar (week strip + agenda) | working |
| Doktor (list / edit / toggle / add) | working |
| Kerusi rawatan (list / rename / toggle / add) | working |
| Perkhidmatan (list / edit / toggle / add) | working |
| Analitik (KPIs + three bar charts, range filter) | working |
| Tetapan | read-only session + configuration summary |
| Lagi (module grid + logout) | working |

## Removed

- Desktop sidebar and multi-column dashboard layout.
- `SOON` badges.
- Pre-auth "72%" utilisation and sample schedule rows.
- Scroll-to-section navigation on the staff page.
