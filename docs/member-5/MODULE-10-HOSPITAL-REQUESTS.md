# Member 5 — Module 10: Hospital blood requests (Sprint 2)

**Screens:** H-03 `/hospital/requests/new` · H-04 `/hospital/requests/[id]/match` · H-05 `/hospital/requests/[id]` ·
H-06 `/hospital/requests/[id]/edit` · H-07 `/hospital/requests` · H-01 `/hospital` now lists real requests.
**Requirements:** FR-REQ-01 … FR-REQ-10, FR-DON-13 (contact only for Willing donors), FR-ADM-03/04/07 (integration),
A-12, A-14, A-17, UC-04, DR-01.
**Status:** delivered, 14/14 cards. Module 17's **delivery date** is built into this module (see §4).

## 1. What was built

| Card | What | Where |
| --- | --- | --- |
| 10.1 | H-03 form (group, component, units, urgency buttons, needed-by, delivery date, contact person and phone, collection bank, "no patient names" note, Submit request / Cancel) | `app/hospital/requests/new/page.tsx`, `components/forms/request-form.tsx` |
| 10.2 | Validation and submission, request number `REQ-YYYY-NNNN` | `lib/requests/rules.ts` (`validateRequestInput`), `POST /api/hospital/requests` |
| 10.3 | H-04 request number, summary with delivery date, matching banks, potential-donor line | `app/hospital/requests/[id]/match/page.tsx` |
| 10.4 | Statuses and transitions | `canTransition`, `markPartial`, `markFulfilled`, `cancelRequest` |
| 10.5 | H-05 detail | `app/hospital/requests/[id]/page.tsx` |
| 10.6 | H-06 edit | `app/hospital/requests/[id]/edit/page.tsx`, `PATCH /api/hospital/requests/[id]` |
| 10.7 | Cancellation with a reason (H-06 block and H-05 button) | `components/forms/request-cancel.tsx`, `POST .../status` |
| 10.8 | H-07 list: Active and History, filter pills | `app/hospital/requests/page.tsx`, `splitRequests` |
| 10.9 | Automatic expiry at needed-by | `sweepExpiredRequests` |
| 10.10 | Visibility: only the owning hospital; banks see active requests only | `hospitalGuard`, `getOwnRequest`, `isVisibleToBanks` |
| 10.11 | Offers and willing donors on H-05, donor outcome buttons | `loadBankOffers`, `loadWillingDonors`, `POST .../outcome` |
| 10.12 | Demo requests and walkthrough | `ensureMember5Demo` in `scripts/seed.ts`; §7 below |

No frozen foundation file was edited. New files plus migration `011_hospital_requests` only. The only existing
files touched outside Member 5's area are the two Member 2 integration points in §6, the audit action list, the
admin audit labels, the H-01 page and the hospital layout.

## 2. Statuses (A-14)

`open` → `partially_fulfilled` → `fulfilled`; `cancelled` and `expired` can follow either active status.
Final statuses (`fulfilled`, `cancelled`, `expired`) never change. Edit, cancel and every status action are
refused (409) on a final status.

| Action | Rule |
| --- | --- |
| Mark partially fulfilled | Hospital types the **total units received so far**: whole number, at least 1, more than already received, fewer than the units requested |
| Mark fulfilled | All units counted as received |
| Cancel | Reason of 3 to 300 characters is required |
| Expire | Automatic when the needed-by time passes on an active request; reason `needed_by_passed`, no actor |

Every change writes a `request_history` row and an audit entry.

## 3. Validation

| Field | Rule | Error codes |
| --- | --- | --- |
| Blood group | one of the eight groups | required, invalid |
| Component | Whole blood, Red blood cells, Platelets, Plasma | required, invalid |
| Units | whole number 1–100 (a JSON number or a string both work) | required, invalid |
| Urgency | Critical, Urgent, Planned | required, invalid |
| Needed by | real Karachi date and time, later than now | required, invalid, past |
| Delivery date | see §4 | required, invalid, past, afterNeededBy |
| Contact person | 2–100 characters | required, tooShort, tooLong |
| Contact phone | Pakistani mobile (`+923…` or `03…`), stored as `+92…` | required, invalid |
| Collection bank | optional, a verified bank id | invalid |

The API answers `400` with `{ errors: [{ field, message: <code> }] }`. The pages translate the codes into
English or Urdu. **No patient name or medical detail is collected** and a `patientName` field in a request is
ignored.

## 4. Delivery date (FR-REQ-10, SRS v1.2)

Required, a calendar date, not earlier than today in Karachi, not later than the needed-by date (the same day is
allowed). Editable only while the request is Open or Partially Fulfilled. It is shown on H-04, H-05 and in the
request notifications (`deliveryDate` is passed to Module 14). On edit, a date that was **not changed** is not
checked against today again, so a quantity-only edit is never blocked by an old date. Member 1's Module 17 cards
17.3–17.6 (data model, display, notifications, tests) can build on this implementation.

## 5. Notifications (Module 14, Member 1)

* New request: `notifyBanksOfNewRequest` (best effort; a failure never undoes the request).
* Edit: `notifyRequestChanged` to the people who already responded.
* Expiry and cancellation: closure notice to the same audience.
* Admin hides a request (A-05): `notifyRequestHidden` tells the hospital's users (English and Urdu), then the audience.

## 6. Member 2 integration (handoff section 12)

| Obligation | Done in |
| --- | --- |
| `requests` table with the expected columns | migration `011_hospital_requests` |
| Request hide/cancel in `resolveFlag` | `lib/admin/flags-data.ts` (sets `cancelled_at`, `cancel_reason`, writes history; `not_hideable` when already closed) |
| Hide notification | `app/api/admin/flags/resolve/route.ts` → `notifyRequestHidden` |
| `FlagButton` on H-05 | active requests only |
| Demo requests in Member 5's seed | `ensureMember5Demo` |
| Request report/flag/hide tests | `scripts/verify-requests.mjs` §7 |
| Docs updated | `docs/WIREFRAMES.md`, `TRACEABILITY*.md`, `SPRINT-2-BACKLOG.md`, `docs/member-2/*`, `tests/member-2/SPRINT-2-RESULTS.md` |

## 7. Demo walkthrough (about 5 minutes)

1. `pnpm db:reset && pnpm db:seed && pnpm dev`. Log in as `hospital@demo.wasl` / `WaslDemo#2026`.
2. **H-01**: the active requests are listed; "My requests" opens H-07.
3. **H-07**: Active shows the Critical O- and the Urgent O- requests first, then Planned; History shows Fulfilled,
   Cancelled and Expired. Try each filter pill.
4. **H-02 → H-03**: search O- Red blood cells, press Create request: group and component are already filled in.
5. **H-03**: submit with a past delivery date to see the inline error, then fix it and submit.
6. **H-04**: note the request number, the delivery date and the matching banks.
7. **H-05**: mark 2 units received (Partially fulfilled), then Mark fulfilled. The status history shows each step.
8. **H-06**: edit another request (units, urgency, dates) and cancel one with a reason.
9. Log in as `bank@demo.wasl` and report a request with the Report button, then as `admin@wasl.pk` open A-05,
   hide it with a reason, and see the hospital's notification and A-07's request tab.

## 8. Data contract for Modules 11, 12 and 13 (Members 3 and 4)

> **Update, Sprint 2:** Module 13 (Member 4) now creates `request_responses` and `request_matches` (migration `012_donor_matching`). `request_matches.notified = true` is what H-04 counts. A-07's "responses" figure counts every row of `request_responses`, including Declined and Withdrawn.

H-05 and H-04 already read these tables **if they exist** (`relationExists` guard; empty state otherwise). When
you create them, use these names so the screens light up with no change on Member 5's side.

**`request_offers`** (Module 12, bank offers): `id uuid`, `request_id uuid → requests(id)`,
`bank_organization_id uuid → organizations(id)`, `units int`, `reserved_units int`, `status text`
(`offered` / `reserved` / `withdrawn` / `released` …), `created_at timestamptz`.

**`request_responses`** (Module 13, donor responses): `request_id uuid → requests(id)`, `donor_id uuid`
(donor profile or user id, the same one `request_donor_outcomes.donor_id` uses), `response text`
(`willing` / `declined` / `withdrawn`), and `responded_at` **or** `created_at timestamptz`.

**`request_matches`** (Module 13, optional): one row per notified donor with `request_id`; when absent the
potential-match count falls back to `request_match` notifications.

Rules that stay on Member 5's side: contact details are shown only for `response = 'willing'`
(`visibleDonorContact`); closed requests accept no outcome changes; hospitals see only their own requests.
Banks must only see requests where `isVisibleToBanks(status)` (active). The `requests` columns are in
[`DATA-MODEL.md`](DATA-MODEL.md).

## 9. Known limits

* Bank offers, donor responses and the "donors notified" count stay empty until Modules 12 and 13 add their
  tables; nothing is seeded for them here.
* Expiry runs when a hospital page, the list API or the hospital layout is opened (no background scheduler).
  A request therefore flips to Expired the next time anyone from the hospital opens the app; the A-07 report counts
  by stored status.
* WhatsApp has no provider yet (Module 14 limit).
