# Member 3 - Sprint 2 results (Modules 11 + 12, plus the B-07 audit closure)

**Sprint:** Sprint 2 · **Executed:** 6 December 2026 · **Environment:** Node.js 24/26 · Next.js 15.5 · embedded PostgreSQL (PGlite)
**Scope:** Module 11 (broadcast requests to banks), Module 12 (offers/reservations), and the final B-07 record-donation screen.

## Gates

| Gate | Result | Evidence |
| --- | --- | --- |
| `pnpm test` (whole suite) | **559 / 559 pass, 0 fail** | `results/sprint2-unit-tests-latest.txt` |
| Module 12 offer rules | **10 / 10 pass** | `tests/member-3/unit/offer-rules.test.ts` |
| B-07 donation validation | **6 / 6 pass** | `tests/member-3/unit/record-donation.test.ts` |
| B-07 end-to-end check | **7 / 7 pass** | `results/sprint2-record-donation-latest.txt` |
| `pnpm typecheck` | clean | final build |
| `pnpm build` | compiled successfully | final build |
| Manual cases | see `MANUAL-TEST-CASES-SPRINT2.md` and `MANUAL-TEST-CASES-B07.md` | — |

## Module 11 - broadcasting

| Item | Status | Evidence |
| --- | --- | --- |
| B-06 open requests visible to every verified bank | Done | `/bank/requests`; broadcast data function |
| Matching-stock indicator | Done | "Matches my stock: N units" computed from approved/unexpired/unreserved batches |
| New-request notifications to matching banks | Done | Module 14 `notifyBanksOfNewRequest` called from `requests/data.ts` |
| Change/closure notices | Done | Module 14 `notifyRequestChanged` |
| Filters and empty states | Done | All / matches my stock / Critical & Urgent |

## Module 12 - offers and reservations

| Item | Status | Evidence |
| --- | --- | --- |
| Offer units from B-06 | Done | `POST /api/bank/requests/[id]/offers` |
| Offer validation (stock, open request, one active offer) | Done | `tests/member-3/unit/offer-rules.test.ts` |
| Optional reservation with six-hour hold | Done | `inventory_reservations` + `Reserved` movement |
| Withdraw / release on closure | Done | withdraw route + request status route + B-06 reconciliation |
| Hospital offer list on H-05 | Done | Member 5's H-05 reads `request_offers` |
| Offer notification to the hospital | Done | Module 14 `notifyHospitalOfOffer` |
| Demo offer seed | Done | `scripts/seed.ts` |

## B-07 - record donation (audit closure)

The last placeholder screen from Sprint 1 was completed during the final audit:

- verified blood bank only (`requireVerifiedOrganization` + role guard);
- donor identified by registered mobile, donation date not in the future;
- inserts a `recorded_by_org` entry in the donor's history with the bank as the recorder;
- refuses an unknown donor, an invalid phone, a future date and a duplicate same donor/date/bank;
- every record is audited (`donation_recorded`);
- end-to-end script output: `results/sprint2-record-donation-latest.txt` (7/7).

## How to reproduce

```powershell
cd wasl
pnpm db:seed
pnpm dev            # separate window
node tests/run-all.ts
node scripts/verify-requests.mjs   # request/bank integration around the offer flow
node tests/member-3/unit/offer-rules.test.ts
node tests/member-3/unit/record-donation.test.ts
```

The offer flow itself is exercised manually through B-06 and H-05 (`MANUAL-TEST-CASES-SPRINT2.md`);
there is no separate offer API script.

## Defects

No open defects in Member 3's scope.
