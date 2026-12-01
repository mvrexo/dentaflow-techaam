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

## Coverage — read this honestly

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
