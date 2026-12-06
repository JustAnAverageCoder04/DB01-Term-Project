# Member 1 — Module 14: request-related notification workflows (Sprint 2)

**Status:** foundation implemented; integration wiring is called by the request modules as they land.
**Migration:** `009_request_notifications` (append `request_id` + `dedupe_key` to `notifications`, create `notification_deliveries`).
**Tests:** `tests/member-1/unit/request-notifications.test.ts` (25 tests; whole suite 370/370).
**Build:** typecheck + production build pass.

## What this module provides

| Card | Delivered in this foundation |
| --- | --- |
| 14.1 Notification centre request categories and links | New categories `request_broadcast`, `request_match`, `request_response`, `request_offer`, `request_updated`, `request_closed`; EN/UR labels; in-platform row carries `request_id` and deep link |
| 14.2 Request notification content (EN/UR) | Bilingual templates with blood group, component, units, hospital + verified badge, urgency, needed-by, delivery date (when present), area and link; no patient information |
| 14.3 Channel selection by urgency | Pure `externalChannels()`: Critical/Urgent donors use SMS + WhatsApp where enabled; Planned requests produce no donor notices; banks get SMS only when the bank enabled it; hospital notices stay in-platform |
| 14.4 Delivery status, retry and dedupe | `notification_deliveries` per channel; `dedupeKeyFor()` prevents duplicate notices; `shouldRetryDelivery()` enforces 3 attempts inside 5 minutes; `retryFailedRequestDeliveries()` sweeps failed SMS |
| 14.5 Lifecycle notifications | `notifyRequestChanged()` for edited / closed / fulfilled / cancelled / expired notices to responders and notified banks |
| 14.6 Response and offer notifications to the hospital | `notifyHospitalOfResponse()` and `notifyHospitalOfOffer()`; willing donor contact details are included only after a Willing response |

## Integration API (for Member 3, Member 4 and Member 5)

All functions take the same `RequestNotificationRequest` payload:

```ts
import type { RequestNotificationRequest } from "@/lib/notifications/request-events";

const request: RequestNotificationRequest = {
  requestId: request.id,
  requestNumber: request.requestNumber,
  bloodGroup: request.bloodGroup,
  component: request.component,
  units: request.units,
  urgency: request.urgency,            // "Critical" | "Urgent" | "Planned"
  hospitalName: hospital.name,
  hospitalVerified: true,
  neededBy: request.neededBy.toISOString(),
  deliveryDate: request.deliveryDate,  // optional until Module 17 lands
  area: hospital.area,
  link: `/hospital/requests/${request.id}`,
};
```

Then call the function for the event:

| Event | Caller | Function |
| --- | --- | --- |
| New request → matching banks | Member 3 (Module 11) | `notifyBanksOfNewRequest(request, bankOrganizationIds)` |
| Critical/Urgent request → matched donors | Member 4 (Module 13) | `notifyDonorsOfMatch(request, donorUserIds)` |
| Donor responded / declined / withdrew | Member 4 (Module 13) | `notifyHospitalOfResponse(request, hospitalOrganizationIds, donor, responseVersion)` |
| Bank offered units | Member 3 (Module 12) | `notifyHospitalOfOffer(request, hospitalOrganizationIds, offer, offerVersion)` |
| Request edited or closed | Member 5 (Module 10) | `notifyRequestChanged(request, { donorUserIds, bankOrganizationIds, kind, status, reason, version })` |

`bankOrganizationIds` are the ids of banks holding matching stock (Module 11 computes them);
`donorUserIds` are the matched donor users (Module 13 computes them); `hospitalOrganizationIds`
includes the requesting hospital and, when one was named, the designated collection bank.
`version` must change for a genuine edit (use `updated_at` or a status/offer/response id) so a repeat
trigger is deduplicated.

Retries: run `retryFailedRequestDeliveries()` from the request sweep/script when Module 10 provides
one; it is idempotent and respects the 3×/5-minute rule.

## Wiring (delivered)

The service is wired into the request modules: `src/lib/requests/data.ts` (new request, edits and
closure/expiry/hidden notices), `src/lib/matching/data.ts` (donor match and donor response) and
`src/lib/offers/data.ts` (bank offer). Module 17 fills `deliveryDate` in the payload and the templates
include it. End-to-end evidence: `scripts/verify-requests.mjs` 131/131 and the Member 1 Sprint 2 results.

## Verify

```powershell
cd "C:\Users\tehreem\Desktop\swe project\wasl"
node tests/run-all.ts          # 559/559
node scripts/verify-requests.mjs   # 131/131 (server running)
node node_modules/typescript/bin/tsc --noEmit
```
