# Member 3 — Sprint 2 notes (Modules 11 + 12)

**Scope:** broadcasting hospital requests to blood banks, and blood-bank offers with
optional inventory reservations.
**Branch:** `feature/sprint2-bank-requests` · **Migration:** `013_request_offers`

See also: [`IMPLEMENTATION-NOTES.md`](IMPLEMENTATION-NOTES.md) (Sprint 1 inventory),
[`USER-MANUAL-BLOOD-BANK.md`](USER-MANUAL-BLOOD-BANK.md).

---

## 1. Status

| Submodule | Requirement | Status |
| --- | --- | --- |
| 11.1 Open requests visible to banks | FR-REQ-07 | **Done** — B-06 lists every Open/Partially fulfilled request, urgency order, hospital + verified badge, area, needed-by |
| 11.2 Matching-stock bank selection | FR-REQ-07, FR-INV-08 | **Done** — "Matches my stock: N units" per request, from approved / unexpired / unreserved / non-archived batches |
| 11.3 New-request notifications | FR-NOT-08 | **Delivered by Members 5 + 1** — request creation already notifies the matching banks (`notifyBanksOfNewRequest`), honouring each bank's SMS setting in `bank_monitoring_settings`. Verified, not rebuilt |
| 11.4 Change/closure notifications | FR-NOT-09 | **Delivered by Members 5 + 1** — `notifyRequestChanged` notifies banks that were notified or that offered; the offers half now has data because of our table |
| 11.5 Bank list details + filters | FR-REQ-07 | **Done** — All / Matches my stock / Critical & Urgent pills, empty states |
| 11.6 Demo data + integration checks | — | **Done** — seed adds one demo offer (fresh DB); checks below |
| 12.1 Offer units from B-06 | FR-REQ-07 | **Done** |
| 12.2 Offer validation | FR-REQ-07 | **Done** — active request, remaining need, one active offer per bank, units ≤ free stock |
| 12.3 Optional reservation + hold | FR-INV-04 | **Done** — 6-hour hold on one batch, `Reserved` movement with `related_request_id` |
| 12.4 Release / expiry | FR-INV-04 | **Done** — withdraw releases the hold; closed/expired requests release on the next B-06 load |
| 12.5 Hospital offer visibility | FR-REQ-07 | **Done by Member 5** — H-05 reads `request_offers` and shows bank, units, reserved, time, phone |
| 12.6 Notifications + demo data | FR-NOT-02 | **Done** — `notifyHospitalOfOffer` on creation; seed demo offer |

## 2. Files

**Added**

- `src/lib/bank-requests/data.ts` — broadcast list + per-request matching stock.
- `src/lib/offers/rules.ts` — pure offer rules (`canOffer`, `remainingNeed`, `validateOfferInput`).
- `src/lib/offers/data.ts` — reservable batches, create/withdraw offer, release-on-close, my offers.
- `src/components/forms/offer-request.tsx` — B-06 offer form / withdraw control.
- `src/app/api/bank/requests/[id]/offers/route.ts` — `POST` create offer.
- `src/app/api/bank/offers/[id]/withdraw/route.ts` — `POST` withdraw.
- Migration `013_request_offers` (contract-compliant; adds `reservation_id`, `note`, `withdrawn_at`).
- `tests/member-3/unit/offer-rules.test.ts` — 10 unit tests.

**Changed**

- `src/app/bank/requests/page.tsx` — real B-06 (11.1, 11.2, 11.5, 12.1–12.5).
- `src/lib/i18n/parts/bloodbank.ts` — `bank.req.*`, `bank.filter.*`, `bank.offer.*` in EN + UR.
- `src/lib/audit.ts` — `request_offer_created`, `request_offer_withdrawn` (additive).
- `src/app/notifications/page.tsx` + `notifications.ts` — "Back to your dashboard" link and `notif.back` key.
- `src/app/hospital/layout.tsx` — reconciles offers when a hospital opens any page (12.4).
- `src/app/api/hospital/requests/[id]/status/route.ts` — releases offers the moment a request is cancelled or fulfilled (12.4).
- `scripts/seed.ts` — one demo offer (idempotent, fresh DB only).

## 3. Decisions

- **One active offer per bank per request**, enforced by a partial unique index. A bank
  withdraws before re-offering; withdrawn rows stay as history.
- **A bank may offer up to its own available stock**, even more than the request still
  needs (the hospital decides what to accept). It can never promise more than it holds
  (`available = approved − active holds`), checked again inside the transaction.
- **A reservation is optional and tied to one batch.** The bank picks one of its
  approved, unexpired batches; the hold is a normal `inventory_reservations` row with
  `request_id` set, so the existing availability rule and movement history cover it.
- **Units move only through the inventory module.** Reserving writes `Reserved −N`;
  withdrawing/closure writes `Reservation released +N` — Wasl never moves stock itself.
- **Closing a request releases its offers immediately.** The status route releases on
  cancel/fulfil, and the hospital layout reconciles on every load; a released offer is
  marked **`withdrawn`** so H-05 (which hides only `withdrawn`) stops showing it.
  Migration `014` normalised the earlier `released` rows.
- **Notifications reuse Member 1's engine.** The hospital is told through
  `notifyHospitalOfOffer` (dedupe version = offer id); bank-side broadcast and change
  notices were already wired by Members 5 and 1.
- **H-05 needed no change.** Member 5's page already reads `request_offers` behind a
  `relationExists` guard; creating the table lit it up.

## 4. Evidence

Automated:

```powershell
npm run typecheck        # clean
npm test                 # 552 / 552 (10 new offer tests)
```

Manual API checks against the running app (5 Dec 2026):

| Check | Result |
| --- | --- |
| B-06 shows the 3 active requests, urgency order, hospital badge | pass |
| Matching stock: O− red cells 6 units, A+ platelets 7 units | pass |
| Offer 2 units + reserve 2 from a batch | `{"ok":true}` |
| Batch availability after the hold | 6 → **4 available, 2 reserved** |
| H-05 hospital page | "Bank offers — Karachi Blood Bank — 2 unit(s) offered, 2 reserved" + phone |
| Second offer on the same request | refused `bank.offer.error.exists` |
| Offer 4 against a request needing 2 (bank holds 6) | **accepted** — the bank may offer more than asked, up to its stock |
| Offer 60 against a bank holding 6 | refused `bank.offer.error.tooMany` |
| Withdraw | availability back to 6, `Reservation released` recorded |
| Hospital cancels a request with a reserved offer | first H-05 load already hides the offer; batch returns to 6 available / 0 reserved |
| Filters `?filter=urgent` | only REQ-2026-0001 and 0002 |

Manual browser cases: [`tests/member-3/MANUAL-TEST-CASES-SPRINT2.md`](../../tests/member-3/MANUAL-TEST-CASES-SPRINT2.md)
— **12 / 12 pass**, executed 5 December 2026.

## 5. Coordination

1. **Member 5** — the offer contract in §8 of your Module 10 note is implemented exactly
   (`request_offers` with `units`, `reserved_units`, `status`, `created_at`); H-05 needed
   no change. We also fixed the notification page's missing back link.
2. **Member 1** — `audit.ts` gained two additive actions; `notifications/page.tsx` and
   `notifications.ts` gained one back link + one key. No behaviour changed.
3. **Member 2** — the admin inventory dashboard and reports now see offers only through
   request fulfilment; nothing to change.
4. **Migration ids** — `013` is taken. The next module should use `014_…`.
5. **Database caution** — never run `db:migrate`/`db:seed` while `npm run dev` is running
   on the same PGlite folder; the running process will not see the change and a write can
   be lost. Stop the server, migrate/seed, then restart.

## 5. Audit closure: B-07 record-donation

The last Sprint 1 placeholder, B-07, was completed during the final audit: the page, API and form
insert a `recorded_by_org` donation for a donor identified by registered mobile, validate the date,
refuse unknown donors/duplicates and audit the action. Evidence: `tests/member-3/SPRINT-2-RESULTS.md`,
`tests/member-3/MANUAL-TEST-CASES-B07.md`, `tests/member-3/results/sprint2-record-donation-latest.txt`
(7/7 checks).
