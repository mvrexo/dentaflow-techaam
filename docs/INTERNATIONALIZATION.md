# INTERNATIONALIZATION (i18n)

Updated: 2026-12-01 10:58

## Supported locales

| Language | Locale (BCP 47) | Alias accepted |
|---|---|---|
| Bahasa Melayu (Malaysia) | `ms-MY` | `ms` → normalised to `ms-MY` |
| English | `en` | `en-MY` → `en` |

Default: **ms-MY**. Anything else (`bm`, `id`, `my`, empty, corrupted) normalises to `ms-MY`.
`<html lang>` is set to `ms-MY` or `en` on every switch.

## Files

| File | Role |
|---|---|
| `locales/ms-MY.json` | 91 keys, Bahasa Melayu Malaysia |
| `locales/en.json` | 91 keys, English (malaysian formatting) |
| `js/i18n.js` | engine: `init`, `t`, `setLocale`, `getLocale`, `applyTranslations`, `formatDate/Time/Number/Currency` |
| `js/i18n-ui.js` | builds the selector inside every `[data-lang-switch]` container |
| `scripts/i18n-check.js` | validator (key parity, placeholders, empties, markup keys) |

## Markup contract

```html
<h2 data-i18n="settings.title">Tetapan</h2>
<input data-i18n-placeholder="authentication.username" />
<button data-i18n-aria-label="common.search" data-i18n-title="common.search"></button>
```

Only `textContent` / `setAttribute` are used — no HTML injection. Unknown keys render the key itself and
are logged by `i18n.missingKeys()`.

## Preference persistence

`localStorage["dentaflow.locale"]`, read at boot, written on every switch, with a safe fallback when
storage is blocked (private mode). Survives refresh, restart, login and logout. No personal data stored.

## Regional formatting

`Intl.DateTimeFormat` / `NumberFormat` with `ms-MY` (Malay) or `en-MY` (English), timezone
`Asia/Kuala_Lumpur`, currency `MYR`. Timestamps and database values are never altered by a language switch.

## Validation

```bash
node scripts/i18n-check.js
# keys: ms-MY=91 en=91 | markup keys=17
# RESULT: PASS
```

## Coverage — updated 2026-12-01 11:03

Translated and verified today:

- Staff login page (labels, button, language selector, error messages wired to keys)
- Staff Settings page (title, preferences, language card, operating-hours labels, save button)
- Patient home (tagline, Start Booking, language selector)
- Status labels and error codes available as keys (`statuses.*`, `errors.*`)

**Not yet translated:** dashboard, appointment list/detail, calendar, patient directory/profile, dentist,
chair, service, leave, downtime, analytics screens, and the seven booking screens beyond the home page.
Those strings are still the original Malay text in `staff-app.js` / `booking.js`. The engine is ready for
them — each needs a `data-i18n` hook (static HTML) or a `i18n.t(...)` call (generated markup).

## Verified behaviour

| Test | Result |
|---|---|
| Default locale is `ms-MY`, `<html lang="ms-MY">` | PASS |
| Switch to `en` → labels change instantly, `lang="en"` | PASS |
| Switch back to `ms-MY` | PASS (same mechanism) |
| Preference survives reload | PASS (`Username` after reload) |
| Patient home translates (tagline + CTA) | PASS |
| No horizontal overflow at 320 / 390 with English | PASS |
| Translation parity (91 = 91, placeholders match) | PASS |
| Storage blocked → falls back to ms-MY | code path present (not exercised in a blocked browser) |
| Booking progress preserved on switch | booking screens not yet translated — NOT TESTED |


---

# COVERAGE UPDATE — 2026-12-01 11:03

## Now translated and verified

- **All staff screen headings** (`screens.*`): dashboard, appointments, appointment detail, calendar,
  more, dentists, working hours, chairs, services, analytics, patients, patient profile, the three
  staff-booking steps, and both block screens.
- **Bottom navigation** (Utama / Temujanji / Kalendar / Lagi → Home / Appointments / Calendar / More).
- **Status chips** on every screen — driven by `statuses.*` and refreshed on a locale switch.
- Login page, Settings page, patient home (previous increment).

Verified in the browser: `ms-MY` → `en` changes nav, headings and status chips ("Disahkan" →
"Confirmed") **without leaving the current screen** (`#/dashboard` preserved, no reload, no re-fetch).

## Still untranslated (measured, not estimated)

| File | Hard-coded UI strings left | What they are |
|---|---|---|
| `js/staff-app.js` | ~155 | KPI labels, empty states, buttons (Sunting/Nyahaktif/Pilih), sheet titles, toasts, table headers, filters |
| `js/booking.js` | ~22 | patient booking labels, review rows, validation messages |
| `js/app.js` | ~20 | header labels, home cards, notices |

`staff.html` has 37 `data-i18n` hooks, `index.html` has 2 — the static shell is done; what remains is
**generated markup**, which needs `i18n.t()` at the point of rendering (and a re-render on
`dentaflow:localechange`, already wired).

## Key counts

116 keys per locale, validator PASS, 44 keys referenced by markup.


---

# PATIENT BOOKING INCREMENT

- All 7 booking screen titles translated (`bookingScreens.*`) + hooks in `index.html`.
- ~23 dynamic strings in `js/booking.js` now go through `tr()` with a Malay fallback:
  confirm button, processing/saving, slot notes, availability errors, slot counts, duration lines,
  service/dentist card captions, form validation messages (name / IC / phone).
- Calendar month header and `Intl` formatting follow the active locale (`ms-MY` / `en-MY`).
- `window.TechaamBooking.rerender()` re-renders the current booking screen on a language switch;
  the booking state object is never reset and no request is re-sent.

Verified in the browser: service card `Konsultasi 20 minit · Umum Pilih →` becomes
`Konsultasi 20 min · Umum Select →`; titles `Pilih rawatan` → `Choose treatment`;
`Tarikh & masa` → `Date & time`; month header `Disember 2026` → `December 2026`;
booking selection preserved and hash unchanged during the switch.

Keys: 153 per locale. Remaining hard-coded strings: `js/staff-app.js` (~155), `js/app.js` (~20).


---

# LANGUAGE SELECTOR PLACEMENT (owner request)

The selector now lives **only** in staff **Lagi → Tetapan** (single `[data-lang-switch]` container).
Removed from the staff login page and from the patient home header.

| Page | Selector |
|---|---|
| staff.html → login | none (0 chips) |
| staff.html → Settings | 2 chips (Bahasa Melayu / English) |
| index.html (patient) | none (0 chips) |

Verified: switching inside Settings updates the whole app immediately ("Tetapan" → "Settings",
"Pilihan bahasa telah disimpan." → "Language preference saved.") and persists in `localStorage`.

Consequence: the patient application has no in-page switcher; it follows the locale stored in that
browser (set from the staff Settings screen, or default `ms-MY`).
