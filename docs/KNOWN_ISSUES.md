# KNOWN ISSUES

Updated: 2026-12-01 09:23

## K-01 — RESOLVED 2026-12-01 09:31 — blocks write API returned the list payload

**Root cause (confirmed by execution):** `const method = String(w.method || 'GET')` — n8n does not put `method` on the webhook json, so `method` defaulted to `'GET'` and the list branch `if (method === 'GET' || action === 'list')` ran for **every** request. A second latent defect was found while fixing it: `kl()` formatted the Date with local (UTC) getters and then appended `+08:00`, so every block was written 8 hours early. Both fixed; workflow recreated as `prm1rw1SdJqekEXW` (DENTAL_09_Blocks, published).

### Original report below (historical)


`DENTAL_09_Blocks` (unpublished) answers every POST with `{success:true,data:{blocks:[],total:0}}`.
`action=create` writes no row; `action=deactivate` with an unknown id returns 200 instead of 404, so the
dispatch never runs.

Evidence: 0 rows in `DENTAL_Blocks` after 4 create attempts; availability on 8 Dec unchanged at 60.

Candidate causes (in order of likelihood):
1. n8n executes the published version, which may differ from the draft shown by `get_workflow_details`.
2. `json.body` is not the parsed POST body in this webhook configuration, so `action` falls back and the
   list branch wins.
3. The insert node fails silently with `alwaysOutputData` and the responder keeps the list item via item linking.

Next experiment: two separate paths (`/blocks/list` POST-only, `/blocks/write` POST-only) with the write
workflow containing **no** list branch at all. If write still returns a list payload, the cause is (1) or (2).

## K-02 — RESOLVED 2026-12-01 09:44 — reschedule UI click-path

Ran end-to-end in the browser: detail -> Jadual Semula -> slot -> review -> success. Old reference CANCELLED, new reference CONFIRMED, patient/treatment/dentist preserved.

**Defect found and fixed (K-09):** the reschedule preselect read `state.cat` before the catalogue had loaded, so service/dentist/date came through empty and the slot screen said "Pilih rawatan dahulu". It now derives service, dentist and date from the appointment itself and swaps in the catalogue record once loaded.

## Original K-02 report (historical)

Backend proven; the browser path after the gateway fix was not re-run.

## K-03 — RESOLVED 2026-12-01 09:44 — working-hours editor save

Saved through the browser (removed Saturday): 11 -> 10 periods, Saturday availability 40 -> 0, Friday unchanged at 60. Restored the exact original JSON; Saturday back to 40.

## Original K-03 report (historical)

API path proven (`POST /staff/catalogue` with `working_hours`). UI renders correctly.

## K-04 — three dentists have no working hours

`DEN-77GBB6`, `DEN-CCP5MX`, `DEN-AISYAH` have `working_hours = []`, so they offer zero slots. Data issue,
not a code defect, but it makes the clinic look single-dentist.

## K-05 — no unique constraint on appointments

Two concurrent requests can both pass validation and both insert. Not tested, not protected.

## K-06 — settings screen is read-only

It shows session and counts, never writes. No fake controls were added.

## K-07 — DENTAL_03 validation depth unknown

Not yet inspected for whether it re-checks hours and blocks before insert.


## K-08 — RESOLVED 2026-12-01 09:39 — full-day block (00:00 -> next 00:00) did not change availability

**Root cause:** `klMinutes()` returned `getUTCHours()*60 + getUTCMinutes()`, so an `end_at` at the next midnight evaluated to **0** and the block covered `[0,0)` — no overlap. Fixed by making minutes relative to the queried KL day (`day0`), so a next-midnight end becomes 1440.

**Second defect found while testing chairs:** the block filters were cross-contaminating — `|| !b.dentist_id` / `|| !b.resource_id` meant a chair block also blocked every dentist, so blocking one chair removed all slots. A block now applies to a dentist only when it has no `resource_id`, and to a chair only when it has no `dentist_id`. Fixed and published in `DENTAL_02_Availability`.

## Original K-08 report (historical)


Partial-day leave works (09:00-12:00: 60 -> 32 -> 60). A block spanning the whole day (14 Dec 00:00 to
15 Dec 00:00) was accepted and persisted with correct KL times, but availability for 14 Dec stayed at 60.
Either DENTAL_02's `klDate(b.start_at) === dateStr` check mishandles a midnight start, or the row was not
yet visible. Next test: recreate that block, query availability twice, then read `Compute Slots` block
handling. Workaround until then: use a 08:00-23:59 window for full-day leave.
