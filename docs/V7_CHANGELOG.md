# V7 Changelog — Mobile app shell and screen navigation

## Added

| Path | Purpose |
|---|---|
| `css/shell.css` | phone shell, header, screens, transitions, shared action bar, bottom nav, success badge |
| `js/app.js` | hash router, step guards, header/progress, action bar, focus + scroll management |
| `docs/V7_MOBILE_REDESIGN_REPORT.md` | what changed and why |
| `docs/V7_NAVIGATION_TEST_REPORT.md` | NAV01–NAV20 with real evidence |
| `docs/V7_REGRESSION_TEST_REPORT.md` | post-rewrite functional results |
| `docs/V7_CHANGELOG.md`, `docs/V7_ROLLBACK_GUIDE.md` | this file and the rollback steps |
| `docs/v7-mobile-app/after/` | 10 browser screenshots |

## Changed

### `index.html`

Replaced the single-column dashboard document with an app shell:

- `body.app-body` → `div.phone` → `header.app-header` + `main.screens` + `div.app-action` + `nav.app-nav`.
- Seven `<section class="screen" data-route="…">` blocks: home, booking/service, booking/dentist,
  booking/datetime, booking/details, booking/review, booking/success.
- The old sidebar, top bar, anchors (`#services`, `#booking`) and the `scrollIntoView` button are gone.
- **All ids and classes used by `js/booking.js` were kept**: `serviceList`, `dentistList`, `calGrid`,
  `calMonth`, `calPrev`, `calNext`, `slotGrid`, `slotCount`, `slotHint`, `sumService`…`sumChair`,
  `refInput`, `confirmBtn`, `confirmNote`, `ticketArea`, `liveServices`, `liveDentists`, `liveSlots`,
  `liveShortest`, `serviceCount`, `viewAppt`.
- The per-screen footer buttons were consolidated into one shared bar (`actionNext` + `confirmBtn`).

### `js/booking.js` (presentation-layer only)

| Change | Reason |
|---|---|
| `window.TechaamBooking = { state }` | router needs to read the same state object, not a copy |
| `todayLine` write guarded | element moved out of this page |
| auto-selection of Scaling removed | the guard and progress indicator are only meaningful if the patient chooses |
| `renderTicket` no longer calls `scrollIntoView` | scroll is not navigation |
| `booking:change` / `booking:booked` events dispatched | lets the router sync buttons and open the success screen |
| `state.error` retained until the next selection | a `409` message is no longer wiped by the next summary repaint |
| one availability call at boot to fill the "Slot esok" tile | home tile otherwise showed a dash |

No API call, payload, validator or calculation was modified.

### `appointments.html`

Column width 720px → 460px, body centred, padding aligned with the shell. Lookup, token validation,
reschedule and cancel JavaScript untouched.

### Untouched

`staff.html`, `css/tokens.css`, `css/app.css`, `css/premium.css`, `js/api.js`, `js/appointments.js`,
`js/staff.js`, all five n8n workflows, all Data Tables, all existing records.

## Backend preservation

| Item | Count |
|---|---|
| Workflows created / modified | 0 / 0 |
| Webhook paths changed | 0 |
| API contracts changed | 0 |
| Data Table schema changes | 0 |
| Existing records deleted | 0 |
| Business logic changes | 0 |

Five isolated test appointments were created through the UI during testing (listed in the
regression report).
