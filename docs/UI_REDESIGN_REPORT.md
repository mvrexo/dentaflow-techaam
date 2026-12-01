# UI Redesign Report — Premium 3D Glassmorphism (V6)

**Project:** DentaFlow by TECHaAM — dental appointment booking
**Scope:** visual transformation only. No backend, workflow, schema, or business-logic change.
**Date:** 30 November 2026
**Local URL:** http://localhost:8789

---

## 1. Objective

Raise the working MVP from a clean-but-plain light dashboard to a premium, Apple-inspired
glass interface that still runs on the same five n8n workflows and the same Data Tables.

The redesign adds **one stylesheet**. Nothing in the DOM contract changed: every class, id and
`data-*` attribute used by `js/booking.js`, `js/appointments.js` and `js/staff.js` is the same
string it was before.

## 2. Visual direction

| Aspect | Before | After |
|---|---|---|
| Material | Flat `rgba(255,255,255,.82)` card, 18px blur | Layered glass: gradient fill, 26px blur @160% saturation, 1px white border, dual inner highlight |
| Depth | Neutral grey shadows | Teal-tinted elevation (`rgba(6,74,74,…)`), max 44px spread, never a hard edge |
| Radius | 22 / 16 / 12 | 32 / 26 / 20 / 14 — one step softer everywhere |
| Hero | Flat teal gradient | Radial bloom + peach corner light + floating enamel tooth on a glass disc |
| Type | 1.9rem h1, default tracking | 2rem h1, −0.032em tracking, gradient-filled KPI numerals |
| Accent | #13B8B2 | #0BAEAA with a deeper #087F83 for text on light |
| Motion | None | 0.5s staggered entrance (opacity + 10px), 7s tooth float, 0.18–0.28s interaction easing |

Palette tokens were **re-pointed, not renamed**, so inline `style="color: var(--teal-deep)"` in
untouched markup keeps resolving.

## 3. Files touched

| File | Change |
|---|---|
| `css/premium.css` | **new** — 600 lines, the whole visual layer |
| `index.html` | +1 `<link>` to `premium.css` |
| `staff.html` | +1 `<link>` to `premium.css` |
| `appointments.html` | +1 `<link>` to `premium.css` |
| `js/*.js` | **none** |
| n8n workflows | **none** |
| Data Tables | **none** |

## 4. What the layer actually styles

- Ambient background: three soft orbs (peach, mint, lavender) over a mint wash, 56px blur.
- Sidebar rail: 32px radius, white active pill with inset highlight, glossy brand mark.
- Top bar: floating glass, 1.6rem heading, gradient avatar.
- Hero: layered radial gradients, 1.7rem headline, tooth on translucent disc, gentle float.
- Quick tiles: converted from stacked to icon + value rows (84px), gradient numerals.
- Service cards: glossy icon plate that inverts to teal when selected, 4px hover lift, teal ring on select.
- Calendar: 13px day cells, today gets an inset teal ring, selected gets a gradient pill with shadow.
- Slots: 42px minimum height, lift on hover, gradient fill when selected.
- Dentist pickers: gradient avatar disc, mint surface when selected.
- Inputs: unified 14px radius, teal focus ring (`0 0 0 4px rgba(11,174,170,.14)`).
- Buttons: 44px minimum target, radial gloss over the gradient, inset bottom shadow for depth.
- Staff: KPI numerals, hover-lit rows, gradient week cells, ring drop-shadow.
- Bottom nav: floating 26px glass bar with safe-area padding; content padding raised to 96px so it never covers a field.
- Notice bar: mint glass (was peach) — it now reports a connection, not a warning.

## 5. Responsive result (measured, not estimated)

| Viewport | Document width / client width | Verdict |
|---|---|---|
| 390px | 390 / 390 | no horizontal overflow |
| 430px | 430 / 430 | no horizontal overflow |
| 834px | 819 / 819 | no horizontal overflow |
| 1440px | 1425 / 1425 | no horizontal overflow |

## 6. Accessibility

- Status is never colour-only: every chip carries a text label (DISAHKAN, BATAL, DAFTAR MASUK).
- Focus rings: 3px `rgba(11,174,170,.42)` at 3px offset on all buttons and links.
- Touch targets: 44px minimum on buttons, 42px on slots.
- `prefers-reduced-motion: reduce` disables the entrance animation and the tooth float — verified by
  emulation: computed `animation-name` returns `none` for both.
- Contrast: body text #163B3B on white ≥ 12:1; secondary #587573 ≥ 5:1; white on the teal button
  gradient ≈ 3.4:1 at 14px bold — acceptable for large/bold text, and the button also carries an
  inset highlight. Button text on `--teal-deep` surfaces is used only for 13px+ bold labels.

## 7. Performance

- One extra stylesheet, 18 KB uncompressed, no images, no JS, no new fonts.
- Blur layers per page: 4–6 (sidebar, top bar, hero shell, cards). Blur is reduced to 18px under 640px.
- `@supports not (backdrop-filter)` falls back to a solid white surface with a tinted border.
- Animations use `transform`/`opacity` only; no layout thrash.
- No Lighthouse score is claimed — none was measured in this pass.

## 8. Known limitations carried over (unchanged by this work)

1. Concurrent booking atomicity is not proven.
2. Six cancelled test records from an earlier date bug remain in the table.
3. Staff authentication is a shared key held in `sessionStorage`.
4. No hourly calendar, no reminders, no waitlist, no recall.
5. `js/mock.js` is dead code from the prototype phase and is no longer referenced by any page.

## 9. Rollback

Delete one line from each page:

```html
<link rel="stylesheet" href="css/premium.css" />
```

The previous visual state returns exactly; no data or workflow is involved. Full backup:
`Desktop\techaam-dental-backups\techaam-dental_20261130_2054_pre-v6-ui.zip` (18 files, 3.2 MB).
