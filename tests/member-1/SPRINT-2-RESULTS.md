# Member 1 - Sprint 2 results (Modules 14 + 17)

**Sprint:** Sprint 2 · **Executed:** 6 December 2026 · **Environment:** Node.js 24/26 · pnpm 11 · Next.js 15.5 · embedded PostgreSQL (PGlite)
**Scope:** Module 14 (request-related notification workflows) and Module 17 (delivery-date requirement).

## Gates

| Gate | Result | Evidence |
| --- | --- | --- |
| `pnpm test` (whole suite) | **559 / 559 pass, 0 fail** | `results/sprint2-unit-tests-latest.txt` |
| Module 14 unit tests (`tests/member-1/unit/request-notifications.test.ts`) | **25 / 25 pass** | included in the suite output |
| `node scripts/verify-requests.mjs` | **131 / 131 pass** (includes H-03/H-04/H-05/H-06 delivery date, request lifecycle and notification triggers) | `results/sprint2-requests-api-latest.txt`, `.json` |
| `node scripts/verify-api-lifecycle.mjs` | **29 / 29 pass** (Sprint 1 regression) | `results/sprint2-api-lifecycle-latest.txt` |
| `pnpm typecheck` | clean | `results/sprint2-typecheck-latest.txt` |
| `pnpm build` | compiled successfully | `results/sprint2-build-latest.txt` |
| Manual cases TC-M1-S2-17-... | **12 / 12 Pass** | `SPRINT-2-MANUAL-TEST-CASES.md` |

## Module 14 - request notifications

| Card | What was verified | Evidence |
| --- | --- | --- |
| 14.1 Notification centre request categories and links | Request categories render with EN/UR labels and deep links; rows carry `request_id` | notification page + `i18n/parts/notifications.ts`; unit tests |
| 14.2 Request notification content (EN/UR) | Templates include group, component, hospital + verified badge, urgency, needed-by, delivery date, area and link; no patient data | `request-events.ts`; 25 unit tests |
| 14.3 Channel selection by urgency | Critical/Urgent SMS + WhatsApp where enabled, Planned no donor match, banks SMS only when enabled, hospital in-platform | unit tests; wired by Modules 10, 12 and 13 |
| 14.4 Delivery status, retry and dedupe | `notification_deliveries` rows; dedupe keys; 3x/5-minute retry rule | migration `009_request_notifications`; unit tests |
| 14.5 Lifecycle notifications | Edited/fulfilled/cancelled/expired notices delivered to responders and notified banks | `requests/data.ts` calls `notifyRequestChanged`; `verify-requests` |
| 14.6 Response and offer notifications to the hospital | Donor response and bank offer notices; donor contact only after Willing | `matching/data.ts` and `offers/data.ts` call the service; unit tests |

The service is wired into the request modules: `src/lib/requests/data.ts` (new request + changes/closure),
`src/lib/matching/data.ts` (donor match + response) and `src/lib/offers/data.ts` (bank offer).

## Module 17 - delivery date

The delivery date was implemented inside Module 10 (migration `011_hospital_requests`, request rules,
H-03/H-04/H-05/H-06) with Member 1's SRS v1.2 and wireframe amendments. Member 1 verified it end to end:

- required field, today accepted, yesterday rejected, after-needed-by rejected, equal-to-needed-by accepted
  (`verify-requests` checks);
- editable on H-06 while Open/Partially Fulfilled; read-only for final requests;
- displayed on H-04 and H-05;
- carried into request notifications (`toNoticeRequest` + `request-service` templates).

## How to reproduce

```powershell
cd wasl
pnpm db:seed
pnpm dev            # separate window
pnpm test
node scripts/verify-requests.mjs
node scripts/verify-api-lifecycle.mjs
pnpm typecheck
pnpm build
```

## Defects

No open defects in Member 1's Sprint 2 scope.
