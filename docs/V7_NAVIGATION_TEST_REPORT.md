# V7 — Navigation Test Report

Method: real Chrome via CDP against http://localhost:8789 with the real n8n backend.
Every row below was executed; nothing is inferred.

**Result: 20 PASS · 0 FAIL · 0 BLOCKED · 0 NOT TESTED.**

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| NAV01 | Home loads independently | `#/home`, only home visible | `#/home`, 1 visible screen | PASS |
| NAV02 | Mula Tempah → Service | route changes to service screen | `#/booking/service`, title "Pilih rawatan" | PASS |
| NAV03 | Mula Tempah does not scroll | no document scroll, new screen at top | home `scrollTop` was 75 → new screen `scrollTop` 0, `window.scrollY` 0 | PASS |
| NAV04 | Home hidden after navigation | home not visible | `visibility: hidden` on `#screen-home` | PASS |
| NAV05 | Service → Dentist | route + 3 dentist controls | `#/booking/dentist`, 3 controls (Mana-mana + 2 dentists) | PASS |
| NAV06 | Dentist → Date & Time | route + slots | `#/booking/datetime`, 24 slots, "65 slot kosong" | PASS |
| NAV07 | Date & Time → Details | route + mini summary filled | `#/booking/details` · "Semakan Braces / Dr. Aisyah Rahman / Kha, 3 Dis, 09:05" | PASS |
| NAV08 | Details → Review | route + summary accurate | `#/booking/review` · Scaling / Aisyah / Sel, 1 Dis 2026 / 10:50 / 30 minit | PASS |
| NAV09 | Review submits through real API | appointment created in n8n | 5 real bookings created during testing, e.g. `DF-MX3B5OV0KDN` | PASS |
| NAV10 | Success after backend confirmation | success screen + reference | `#/booking/success`, `DF-MX3BC24VP5V`, 5 ticket rows | PASS |
| NAV11 | Failure must not open Success | stay off success, show error | injected `409 SLOT_TAKEN` → `#/booking/datetime`, success `hidden` | PASS |
| NAV12 | Back preserves selections | treatment + slot retained | back → dentist, ctx "Scaling"; forward → slot `09:05` still active | PASS |
| NAV13 | Browser Back / Forward | routes move correctly | `history.back()` → `#/booking/dentist`; `forward()` → `#/booking/datetime` | PASS |
| NAV14 | Changing an earlier choice invalidates stale data | slot cleared, guard blocks | service changed Scaling→Check-up: no active slot; `Nav.go('booking/details')` bounced to `#/booking/datetime` | PASS |
| NAV15 | Bottom navigation | correct screen + active state | nav "Utama" → `#/home`; `aria-current=page` on Utama | PASS |
| NAV16 | Invalid / deep routes recover | earliest valid step | `#/booking/review|datetime|details|success` → `#/booking/service`; `#/bogus` → `#/home` | PASS |
| NAV17 | No inactive screens visible | exactly one visible | `1` visible screen at every step | PASS |
| NAV18 | Reduced motion respected | no screen animation | `animation-name: none` with `prefers-reduced-motion: reduce` | PASS |
| NAV19 | Desktop patient app stays mobile-sized | ~460px | `460px` at 1440px viewport | PASS |
| NAV20 | Smartphone layout full width | shell = viewport | `390px` at 390px viewport, `scrollWidth` 390 = `innerWidth` | PASS |

## Defects found during this pass and fixed

1. **Inactive screens rendered blank.** The `hidden` attribute (display:none) overrode the CSS
   visibility system, so every screen except Home painted nothing. `paint()` now clears the attribute
   and lets CSS own visibility.
2. **`hidden` on header controls ignored.** `.hdr-back{display:grid}` beat the UA `[hidden]` rule, so
   a back arrow appeared on Home and the step dots never disappeared. Added
   `.hdr-back[hidden], .hdr-steps[hidden]{display:none!important}`.
3. **Deep links ignored the guard.** The first boot used `{force:true}`, bypassing guards; the guard
   chain also stopped after one hop. Now it loops to a stable step and `paint()` writes the address
   bar so the URL can never disagree with the screen.
4. **Header back overshot.** `history.back()` walked past the flow (datetime → home in two taps)
   because `replaceState` entries collapse. The header button now steps one route back;
   hardware/browser Back keeps native history behaviour.
5. **Success actions floated over the ticket.** The screen still used the old sticky `.screen-foot`
   (a leftover from the long-page layout). Replaced with an in-flow `.success-actions` grid.
6. **"Lihat temujanji" rendered as a plain link.** The anchor lacked the base `.btn` class, so only
   `.btn-primary` colours applied. Fixed.
7. **CTA bar sliced through the slot list.** Per-screen sticky footers were replaced by one shared
   action bar pinned above the nav (`785–849px`, nav at `862px`) with a blurred backdrop.

## Notes

- The header progress indicator uses 5 steps; the success screen shows all five filled and the
  eyebrow reads "Selesai".
- `Escape` steps back one route (keyboard convenience), tested manually in the browser.
