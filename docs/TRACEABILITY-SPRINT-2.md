# Wasl — Sprint 2 traceability

Maps the Sprint 2 requirements worked on so far (Modules 10–17) to implementation,
documentation and evidence. Sprint 1 traceability remains in [`TRACEABILITY.md`](TRACEABILITY.md).

**Status:** Sprint 2 complete. Module 14 (request notifications) is implemented and wired into Modules 10, 12 and 13. Module 17 (delivery date) is implemented inside Module 10 with the SRS v1.2, wireframe and test updates. Modules 15 and 16 were delivered by Member 2; Module 10 by Member 5; Modules 11 and 12 by Member 3; Module 13 by Member 4. Last verified: 6 December 2026.

## Module 14 — request-related notification workflows (Member 1)

| Requirement | Implementation | Tests / evidence | Status |
| --- | --- | --- | --- |
| **FR-NOT-04** — every notification stored in the in-platform centre | `src/lib/notifications/request-service.ts` (`deliver` always writes the notification row); `src/lib/notifications.ts` (`createNotification`) | Unit tests for content; notification centre page reads the rows | Implemented; triggers wired in Modules 10-13 |
| **FR-NOT-05 / FR-NOT-06** — SMS / WhatsApp where feasible | `externalChannels()` in `src/lib/notifications/request-events.ts`; `sendSms` adapter; WhatsApp has no provider yet (`notification_deliveries` records `failed` with `whatsapp_not_configured`) | Channel-policy unit tests | Implemented and wired |
| **FR-NOT-07** — channel policy by urgency (A-24) | `externalChannels()`: Critical/Urgent SMS + WhatsApp where enabled; Planned produces no donor match; banks only when the bank enabled SMS; hospital in-platform | Channel-policy unit tests | Implemented and wired |
| **FR-NOT-08** — request notification content | Bilingual templates in `buildRequestNotification()` with group, component, hospital + verified badge, urgency, needed-by, delivery date (when present), area, link; no patient information | Content unit tests + no-patient assertions | Implemented and wired |
| **FR-NOT-09** — edited / closed notices | `notifyRequestChanged()` service function | Unit tests for updated/closed content | Implemented; trigger wired in Module 10 |
| **FR-NOT-10** — delivery status, retry, dedupe | `notification_deliveries` table (migration `009_request_notifications`); `dedupeKeyFor()`; `shouldRetryDelivery()` 3×/5 min; `retryFailedRequestDeliveries()` | Dedupe and retry unit tests | Implemented and wired |
| **FR-NOT-11** — escalation support | Transport/dedupe hooks documented for Module 13's escalation sweep (`docs/member-1/MODULE-14-NOTIFICATIONS.md`) | Policy tests; `matching-rules.test.ts` (timing, once-only, willing count) | Implemented: Urgent next 50 after 2 h, Critical +10 km after 30 min (run when pages load, no background scheduler) |
| **FR-NOT-02** — response / offer notices to hospital | `notifyHospitalOfResponse()`, `notifyHospitalOfOffer()` | Content tests | Implemented — Module 12 offers and Module 13 responses trigger it |
| **FR-NOT-01 / FR-DON-12** — privacy | Willing response reveals donor contact; declined/withdrawn do not | Response-content unit tests | Implemented and wired |

Module 14 integration contract: [`member-1/MODULE-14-NOTIFICATIONS.md`](member-1/MODULE-14-NOTIFICATIONS.md).

## Module 17 — delivery date (Member 1)

| Requirement | Change | Documentation | Test / code status |
| --- | --- | --- | --- |
| **FR-REQ-10** (new) | Delivery date required on a request; date-only; today or later; not after needed-by; editable while Open/Partially Fulfilled; shown on H-04/H-05 and to banks/donors; informational only | **SRS v1.2** (`docs/source/Wasl-SRS-v1.2.pdf`), change log in [`SRS-AMENDMENTS.md`](SRS-AMENDMENTS.md) | Field implemented inside Module 10 (migration `011`, `rules.ts`, H-03/H-04/H-05/H-06, tests); Member 1's cards 17.3–17.6 build on it |
| FR-REQ-01 | Field list + validation amended | SRS v1.2 §3.1 | Implemented in `validateRequestInput`; unit tests + live checks |
| FR-REQ-08 | Delivery date editable with other fields | SRS v1.2 §3.2 | Implemented in `validateEditInput`; unchanged dates are not re-checked |
| FR-NOT-08 | Request notifications include delivery date | SRS v1.2 §3.3; Module 14 templates already accept `deliveryDate` | Implemented; delivery date is included in the request-service payload and templates |
| UC-04 | Main flow step 1 includes delivery date | SRS v1.2 §3.4 | Documented |
| DR-01 | Delivery-date integrity rule | SRS v1.2 §3.5 | Implemented and verified |
| §4.1 / §4.2 | Request information row + status note | SRS v1.2 §3.6/§3.7 | Documented |
| Wireframes | H-03/H-04/H-05/H-06 revised | [`Wasl-Wireframes-Sprint2-Amendment.pdf`](source/Wasl-Wireframes-Sprint2-Amendment.pdf); [`WIREFRAMES.md`](WIREFRAMES.md) | Documented |
| Manual tests | Delivery-date cases | [`tests/member-1/SPRINT-2-MANUAL-TEST-CASES.md`](../tests/member-1/SPRINT-2-MANUAL-TEST-CASES.md) | 12/12 Pass (6 December 2026) |

## Module 15 — consolidated administrator inventory dashboard (Member 2)

| Requirement | Implementation | Tests / evidence | Status |
| --- | --- | --- | --- |
| **FR-ADM-06** — inventory dashboard across verified blood banks | `src/lib/admin/inventory.ts` (pure aggregation) + `inventory-data.ts` (one query over approved/unexpired/unarchived batches of verified banks, active reservations subtracted); A-01 `/admin` | `tests/member-2/inventory.test.ts`; live `/admin` 200 with seeded batches | Implemented |
| 15.3 — bank drill-down | `/admin/banks/[id]` + `loadBankInventory`; read-only, no inventory write route | live bank page 200; module 8.5 by absence of write endpoints | Implemented |
| 15.4 — expiring / low-stock indicators | warning windows from `settings.monitoring`; `monitoring.default_low_stock_threshold`; badges in A-01 | `inventory.test.ts` (windows, threshold) | Implemented |
| 15.5 — demo data and integration checks | `scripts/seed.ts` (`ensureMember2Demo`) seeds both verified banks with mixed approved/awaiting stock | `pnpm db:seed` applied; A-01 renders the rows | Implemented |

## Module 16 — administrator reports and oversight (Member 2)

| Requirement | Implementation | Tests / evidence | Status |
| --- | --- | --- | --- |
| **FR-ADM-04** — users flag content; administrator flag queue | `flags` table (`010_admin_oversight`), `POST /api/flags`, `/admin/flags`; one open flag per reporter/item | `tests/member-2/flags.test.ts`; live create/duplicate/dismiss checks | Implemented for requests, campaigns and organizations |
| **FR-ADM-03** — cancel/hide content with reason, notify organization | `POST /api/admin/flags/resolve`: campaign → cancelled, organization → suspended + verification history; bilingual notification | live dismiss; hide validation; code review | Implemented — hiding a request cancels it and notifies the hospital (`notifyRequestHidden`) |
| **FR-ADM-05** — audit log viewable by administrators | `/admin/audit`, `listAuditEntries` (action/role/text/PKT date filters, paging), translated actions | `tests/member-2/audit.test.ts`; live filters and audit rows | Implemented |
| **FR-ADM-07** — request report by date range | `loadRequestReport` reads `requests`; A-07 Requests tab active (guard remains only as a fallback) | live 200; `verify-requests.mjs` A-07 checks | Implemented and active (reads `requests`, migration `011`) |
| **FR-ADM-08** — donation activity report, aggregate only | `loadDonationReport`: donors/by group, donations, campaign interest, campaigns by status; donor responses from `request_responses` | live donation tab 200; no donor PII selected | Implemented |
| **FR-ADM-09** — pending registrations/campaigns/flags with waiting time | `loadOversight` + three **Waiting for you** cards on A-01 | live `/admin` 200 with counts and oldest wait | Implemented |
| **FR-ADM-10 / NFR-MAIN-01** — administrator-maintained values without code change | `/admin/settings` + `POST /api/admin/settings`, four settings rows in one transaction, `settings_updated` audit | `tests/member-2/settings.test.ts`; live valid 200 / invalid 400 | Implemented |
| Aggregate-only privacy (A-07) | report queries never select donor names/phones; privacy note on the page | live page; code review | Implemented |

Member 2 implementation notes: [`member-2/MODULE-15-16-ADMIN.md`](member-2/MODULE-15-16-ADMIN.md).

## Verification snapshot

| Check | Result (5 Dec 2026) |
| --- | --- |
| Unit suite | **553 / 553 pass** across 21 files |
| TypeScript | `tsc --noEmit` clean |
| Production build | compiled successfully; **62 pages**; A-01/A-05/A-06/A-07/A-08 routes present |
| Migration | `010_admin_oversight` + `011_hospital_requests` applied; flags, compatibility and requests present |
| Live checks | admin pages 200; bank drill-down 200; settings save 200; flag create/dismiss/hide 200; request flag/hide checks 131/131 |

## Module 10 — hospital blood requests (Member 5)

| Requirement | Implementation | Tests / evidence | Status |
| --- | --- | --- | --- |
| **FR-REQ-01** — create a request (group, component, units, urgency, needed-by, contact) | H-03 `/hospital/requests/new`; `validateRequestInput`; `POST /api/hospital/requests` | `tests/member-5/unit/request-rules.test.ts`; `scripts/verify-requests.mjs` §2 | Implemented |
| **FR-REQ-02** — request number `REQ-YYYY-NNNN`, status Open | `request_counters` (per Karachi year), `createRequest` | unit (`formatRequestNumber`); live "numbers increase by one" | Implemented |
| **FR-REQ-03** — statuses and transitions (A-14), cancel with reason | `canTransition`, `markPartial`, `markFulfilled`, `cancelRequest`; `POST .../status` | unit (transitions, partial units, reason); live §5 | Implemented |
| **FR-REQ-04** — auto-expiry at needed-by | `sweepExpiredRequests` (hospital layout, list API, H-07), history + closure notice | unit (`isDueForExpiry`); seed has an expired request | Implemented |
| **FR-REQ-05 / 06** — matching banks and potential donors on H-04 | `findMatchingBanks` (reuses Module 5 search), `countNotifiedDonors`; Module 14 `notifyBanksOfNewRequest` | live H-04 page; empty-state when Module 13 tables are absent | Implemented; the donor count is now live (donors with `notified = true`) |
| **FR-REQ-07** — banks see only active requests | `isVisibleToBanks` | unit | Implemented (rule); bank screens are Module 11 |
| **FR-REQ-08** — edit quantity, urgency, needed-by, delivery date | H-06; `validateEditInput`, `editRequest`, `PATCH /api/hospital/requests/[id]`; responders notified via `notifyRequestChanged` | unit (edit rules); live §4 | Implemented |
| **FR-REQ-09** — My requests: active vs history, filter pills | H-07 `/hospital/requests`; `splitRequests`, `normalizeFilter` | unit (lists); live filter checks | Implemented |
| **FR-REQ-10** — delivery date | see Module 17 table; `checkDeliveryDate` | unit (today / yesterday / after needed-by / equal / Karachi midnight) | Implemented |
| **FR-DON-13** — donor contact only for Willing donors | `visibleDonorContact`; H-05 donors card | unit | Implemented; rows appear when a donor answers Willing (Module 13) |
| **FR-ADM-03/04/07 integration** | `resolveFlag` request branch, `notifyRequestHidden`, `FlagButton` on H-05, A-07 request tab | `scripts/verify-requests.mjs` 131/131 | Implemented |

Full contract and screen-by-screen notes: [`member-5/MODULE-10-HOSPITAL-REQUESTS.md`](member-5/MODULE-10-HOSPITAL-REQUESTS.md).


## Module 13 — Donor matching and responses (Member 4)

| Requirement | Where | Proof | Status |
| --- | --- | --- | --- |
| **FR-DON-07** potential matches (Available, compatible, in range, urgent notices on, no response; Planned never) | `findPotentialMatches`, `runMatching` | `matching-rules.test.ts`; `verify-matching.mjs` | Implemented |
| **FR-DON-08** compatibility table (A-08) | `isCompatible` reads the administrator table | unit (all 8 groups, platelets/plasma same group, edited table) | Implemented |
| **FR-DON-09** 30 km Critical, 15 km Urgent from area centres | `matchingDistanceKm`, `areaDistanceKm` | unit; live | Implemented |
| **FR-DON-10** score 60% proximity + 40% recency, 180-day cap, 90-day interval | `scoreMatch`, `isWithinNotificationInterval` | unit; live (recent donor not notified but may respond) | Implemented |
| **FR-DON-11** "potential matches", eligibility sentence on every screen where a donor can respond | D-01, D-02 (all states), `notice.eligibility` | live wording checks; `impliesEligibility` | Implemented |
| **FR-DON-12** no donor details before Willing; hospital sees a count only | `countNotifiedMatches`, `loadWillingDonors` | live: no name/phone before Willing, shown after, hidden after Withdraw | Implemented (collection-bank view: see Module 13 doc, section 9) |
| **FR-DON-13** donor home list of relevant Open requests with hospital verification | `listRelevantRequests`, D-01 | live | Implemented |
| **FR-NOT-01** Willing / Declined / Withdraw, time-stamped | `respondToRequest`, `request_response_log` | unit transitions; live | Implemented |
| **FR-NOT-02** hospital notified of a response | `notifyHospitalOfResponse` (Willing, Withdrawn) | live | Implemented |
| **FR-NOT-03** "Donation completed" added to the donor's history (Recorded by org) | `recordDonorOutcome` | live outcome flow | Implemented |
| **FR-NOT-11** escalation | `sweepEscalations` | unit; live (matching runs on seeded requests) | Implemented |

## Module 11 — broadcasting requests to blood banks (Member 3)

| Requirement | Implementation | Tests / evidence | Status |
| --- | --- | --- | --- |
| **FR-REQ-07** — banks see every active request | `src/lib/bank-requests/data.ts` (`listBroadcastRequests`), B-06 `/bank/requests`; expired requests swept first | `MANUAL-TEST-CASES-SPRINT2.md` S2-M3-01; live 200 | Implemented |
| 11.2 — matching stock | `ownAvailableUnits()` (approved, unexpired, unreserved, unarchived), shown per request | S2-M3-02 | Implemented |
| 11.3 — new-request notifications | Member 1's `notifyBanksOfNewRequest()`, called by request creation with `findMatchingBanks()` (Member 5); SMS honours each bank's `bank_monitoring_settings.sms_alerts` | Member 1/5 unit tests; live create → bank notification | Implemented (Members 5 + 1, verified here) |
| 11.4 — change / closure notices | Member 1's `notifyRequestChanged()`; its bank audience includes banks that were notified **or** offered (`request_offers`) | live edit/cancel notices | Implemented (audience completed by Module 12) |
| 11.5 — list details, filters, empty state | B-06 filter pills (`?filter=all\|matching\|urgent`), per-row urgency/needed-by/units/matches | S2-M3-03 | Implemented |
| 11.6 — demo data and integration checks | seed requests + inventory; one demo offer on a fresh database | `pnpm db:seed`; live walkthrough | Implemented |

## Module 12 — blood-bank offers and reservations (Member 3)

| Requirement | Implementation | Tests / evidence | Status |
| --- | --- | --- | --- |
| **12.1** offer units from B-06 | `src/lib/offers/data.ts` (`createOffer`), `POST /api/bank/requests/[id]/offers`, `src/components/forms/offer-request.tsx` | S2-M3-04 | Implemented |
| **12.2** validation and one active offer | `validateOfferInput()` (positive, ≤ available stock, reserve ≤ offer/batch), partial unique index `uq_request_offers_active`, stock re-checked inside the transaction | `tests/member-3/unit/offer-rules.test.ts`; S2-M3-05/06 | Implemented |
| **12.3** optional reservation + 6-hour hold | `inventory_reservations` row with `request_id`, `Reserved −N` movement; batch availability drops | S2-M3-07; live 6 → 4 available / 2 reserved | Implemented |
| **12.4** release on withdraw / close / expiry | `withdrawOffer()`; `releaseOffersForClosedRequests()` at the hospital status route, hospital layout and B-06; `Reservation released +N`; released offers are marked `withdrawn` (migration `014`) | S2-M3-08/10; live cancel → first H-05 load already hides the offer | Implemented |
| **12.5** hospital offer visibility | Member 5's `loadBankOffers()` reads `request_offers` (contract §8 of the Module 10 note); bank, units, reserved, time, phone | S2-M3-09 | Implemented (Member 5 screen, no change needed) |
| **12.6** notification + demo data | `notifyHospitalOfOffer()` on creation; `ensureOfferDemo()` in the seed | S2-M3-11; live notification | Implemented |
