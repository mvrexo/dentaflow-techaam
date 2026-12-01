# V7 — Mobile App Redesign Report

**Project:** DentaFlow by TECHaAM
**Change class:** frontend architecture (app shell + screen router). Backend untouched.
**Date:** 30 November 2026
**Local URL:** http://localhost:8789

---

## 1. What changed conceptually

V6 made the booking page *look* premium but it was still one long document: the patient scrolled
from hero to calendar to form. V7 splits that document into **seven independent screens** inside a
centred phone-shaped shell, with hash routing, guarded steps and preserved state.

The patient application now behaves like a native app on a laptop, and fills the viewport on a phone.
The staff dashboard deliberately keeps its wide desktop layout.

## 2. App shell

| Viewport | Behaviour | Measured |
|---|---|---|
| ≥ 641px | centred shell, 460px max, 42px radius, ambient page behind | `460px` at 1440px |
| ≤ 640px | full-width, no radius, `100dvh`, safe-area padding | `390px` at 390px viewport |

The shell is `div.phone` → `header.app-header` + `main.screens` (absolute, one visible) + shared
action bar + `nav.app-nav`. Scrolling happens *inside* a screen; the document itself never scrolls
(`window.scrollY` stays 0).

## 3. Screens

| # | Route | Content |
|---|---|---|
| 01 | `#/home` | hero with 3D tooth, live catalogue tiles, connection notice, links to appointments and staff |
| 02 | `#/booking/service` | 10 services from `GET /dental/services`, duration + category |
| 03 | `#/booking/dentist` | dentists from `GET /dental/dentists` + "Mana-mana" |
| 04 | `#/booking/datetime` | month calendar + real slots from `GET /dental/availability` |
| 05 | `#/booking/details` | patient reference only, with a mini summary |
| 06 | `#/booking/review` | full summary + "Sahkan temujanji" |
| 07 | `#/booking/success` | back-end-confirmed ticket + "Lihat temujanji" + "Kembali ke Utama" |

`appointments.html` keeps its own entry point and token lookup; it is now constrained to the same
460px column so it reads as part of the same product.

## 4. Navigation architecture

- Hash router in `js/app.js`: 7 routes, ordered, with a five-dot progress indicator in the header.
- **Guards**: `dentist` needs a service, `datetime` needs a service, `details` needs a slot,
  `review` needs a slot + 3-character reference, `success` needs a confirmed booking. The chain is
  resolved in a loop, so a cold deep link lands on the earliest satisfiable step instead of an empty
  screen.
- Header back = one route step back (deterministic). Browser Back/Forward still work through
  `pushState`; the address bar always names the screen that is showing.
- Transitions: 240–260 ms translate + fade, direction-aware (`data-dir="fwd|back"`), disabled under
  `prefers-reduced-motion`.

## 5. Booking state

`js/booking.js` keeps its original state object and API calls. It is now exposed as
`window.TechaamBooking.state` so the router can read it without a second source of truth, and it
emits `booking:change` / `booking:booked` events. Nothing is stored in `localStorage`; the reference
is held in memory and never put in the URL.

## 6. Visual system

V6's glass tokens are inherited unchanged (radius 32/26/20/14, 26px blur, teal-tinted elevation).
V7 adds: phone frame, sticky glass header with progress dots, shared action bar above the nav,
floating 4-item nav, success badge animation, and a native-feeling scrollbar-less screen.

## 7. Accessibility

- Every screen heading receives focus on entry (`tabindex="-1"`), so screen readers announce the change.
- Inactive screens are `visibility: hidden` + `aria-hidden="true"` — never reachable by tab.
- Buttons ≥ 44px, inputs 13px/0.95rem with a visible focus ring.
- Status still carries text, never colour alone.
- Reduced motion honoured (verified: `animation-name: none`).

## 8. Files

| File | Status |
|---|---|
| `index.html` | rewritten as the shell + 7 screens (same ids, same classes) |
| `css/shell.css` | **new** — 400 lines |
| `js/app.js` | **new** — router, guards, action bar |
| `js/booking.js` | patched: exposes state, drops autoscroll, dispatches events, keeps last error, fills one home tile |
| `appointments.html` | 460px column, shell-consistent padding |
| `staff.html` | **untouched** |
| `css/premium.css`, `css/app.css`, `css/tokens.css` | untouched |
| workflows / Data Tables / records | untouched |

## 9. Known limitations

Unchanged from V6 and out of scope here: concurrent booking atomicity unproven, six legacy
cancelled test rows still in the table, shared staff key, no hourly calendar, no reminders /
waitlist / recall. `js/mock.js` remains dead code.

New in V7: the success screen cannot be revisited after a reload (no booking state persistence by
design); the five regression bookings created during testing are listed in the regression report.

## 10. Rollback

See `V7_ROLLBACK_GUIDE.md`. Short version: restore `techaam-dental_pre-v7-mobile-navigation.zip`
(35 files, 7.48 MB) or revert the three files listed above.
