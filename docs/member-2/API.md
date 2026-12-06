# Member 2 — API reference (Modules 2 and 8)

The administrator screens are server-rendered pages; they do not have JSON `GET` endpoints. The
state-changing endpoints below are the administrator API, plus `POST /api/flags` for any signed-in
user. All administrator routes are **administrator-only**.

Shared behaviour:

* **Method:** `POST` for every write; the JSON body is read with `readJson`.
* **Origin (CSRF):** `isSameOrigin(request)` runs first on every POST (NFR-SEC-04). A write whose
  `Origin` host does not match the app host is refused with `403`; a missing `Origin` is allowed
  because the session cookie is `SameSite=Lax`.
* **Session and role:** no session → `401`; a signed-in non-administrator → `403`.
* **Validation:** a failure returns `400` with
  `{ "ok": false, "errors": [ { "field": "...", "message": "required" | "invalid" } ] }`.
* **Other errors:** `{ "ok": false, "error": { "code": "..." } }` with `403 forbidden`,
  `404 not_found`, `409` state conflict or `500 server_error`.
* **Success:** `{ "ok": true, ... }`.
* All SQL is parameterized, and multi-row writes run in one transaction.

| Method and path | Purpose | Screen |
| --- | --- | --- |
| `POST /api/admin/verify` | Approve / reject / suspend / reinstate an organization (baseline, Member 1) | A-02 |
| `POST /api/admin/accounts/status` | Deactivate / reactivate an account (Member 2) | A-03 |
| `POST /api/admin/campaigns/decision` | Approve / reject / return a campaign (Member 2) | A-04 |
| `POST /api/flags` | Any signed-in user reports a campaign, organization or request | A-05 |
| `POST /api/admin/flags/resolve` | Hide/cancel the flagged content or dismiss the flag | A-05 |
| `POST /api/admin/settings` | Save the matching, monitoring, compatibility and area settings | A-08 |

---

## 1. `POST /api/admin/verify` — organization decision (A-02)

The route is part of Member 1's verification lifecycle; Member 2's queue calls it.

**Body**

```json
{ "organizationId": "uuid", "decision": "approved", "reason": "optional" }
```

| Field | Values | Rules |
| --- | --- | --- |
| `organizationId` | organization UUID | required |
| `decision` | `approved` · `rejected` · `suspended` · `reinstated` | required; anything else is `400 invalid` |
| `reason` | text | required (≥ 3 characters) for `rejected` and `suspended`; optional for `approved` / `reinstated` (the UI does not ask for one) |

**Effect (one transaction)**

1. `organizations.verification_status` becomes `verified` (approve/reinstate), `rejected` or
   `suspended`; `status_reason` is stored for reject/suspend; `verified_at` is set whenever the
   status becomes `verified`.
2. A `verification_history` row is inserted with the administrator, the decision, the reason and
   the time.
3. After commit: `organization_approved|rejected|suspended|reinstated` is audited and
   `notifyOrganizationDecision` stores an in-platform notification (EN + UR) and sends the SMS to
   the organization's official phone (Dev Outbox when no provider is configured).

**Responses**

| Status | Body |
| --- | --- |
| `200` | `{ "ok": true }` |
| `400` | validation errors |
| `401` / `403` | not signed in / not an administrator / cross-origin |
| `404` | `{ "ok": false, "error": { "code": "not_found" } }` |

---

## 2. `POST /api/admin/accounts/status` — account management (A-03)

**Body**

```json
{ "userId": "uuid", "action": "deactivate" }
```

| Field | Values | Rules |
| --- | --- | --- |
| `userId` | account UUID | required |
| `action` | `deactivate` · `reactivate` | required; anything else is `400 invalid` |

**Effect**

1. `users.status` becomes `deactivated` or `active` in a transaction.
2. On deactivation, every session row for that user is deleted, so the account is signed out at
   once; login and `getSession()` already refuse non-active accounts.
3. `account_deactivated` or `account_reactivated` is audited with the previous status, the new
   status, the target role and the actor.

**Refusals**

| Status | Code | When |
| --- | --- | --- |
| `403` | `self` | the administrator targets their own account |
| `409` | `last_admin` | deactivating the last active administrator |
| `409` | `already_deactivated` | deactivating an account that is already deactivated |
| `409` | `already_active` | reactivating an account that is already active |
| `404` | `not_found` | no such user |

**Responses**

```json
// 200
{ "ok": true, "status": "deactivated" }

// 409
{ "ok": false, "error": { "code": "last_admin" } }
```

---

## 3. `POST /api/admin/campaigns/decision` — campaign review (A-04)

**Body**

```json
{ "campaignId": "uuid", "decision": "reject", "reason": "Venue not confirmed with the organizer." }
```

| Field | Values | Rules |
| --- | --- | --- |
| `campaignId` | campaign UUID | required |
| `decision` | `approve` · `reject` · `return` | required; anything else is `400 invalid` |
| `reason` | text | required (≥ 3 characters) for `reject` and `return`; ignored for `approve` |

**Effect**

1. The campaign must currently be `pending_approval`; otherwise `409 not_pending` (also used when
   a concurrent reviewer wins the race).
2. In one transaction: `status` becomes `approved`, `rejected` or `draft` (`return`), the reason is
   stored, `reviewed_by` / `reviewed_at` are set and `updated_at` is refreshed.
3. `campaign_approved|rejected|returned` is audited.
4. Every active user of the organizer organization gets a bilingual in-platform notification linked
   to `/organizer/campaigns` (title and reason included).
5. On **approve**, Member 4's `notifyDonorsOfApproval(campaignId)` announces the campaign to
   matching donors (FR-CAM-06). A notification failure is logged and never undoes the decision.

**Responses**

```json
// 200
{ "ok": true, "status": "rejected" }

// 409 — already reviewed / no longer pending
{ "ok": false, "error": { "code": "not_pending" } }

// 404 — unknown campaign
{ "ok": false, "error": { "code": "not_found" } }
```

---

## 4. `GET /api/documents/[id]` — supporting documents (used by A-02)

Member 1's endpoint, documented here because the verification queue opens documents through it.

* Any signed-in user reaches it (`401` otherwise).
* `200` only for an administrator or the organization that submitted the document (`DR-04`).
  Everyone else gets `403`.
* The response is the stored bytes with `Content-Type`, `Cache-Control: private, no-store` and
  `X-Content-Type-Options: nosniff`.
* `404` when the document id does not exist.

---

## 5. Audit actions written by these routes

| Action | Route | Entity type |
| --- | --- | --- |
| `organization_approved` | `/api/admin/verify` | `organization` |
| `organization_rejected` | `/api/admin/verify` | `organization` |
| `organization_suspended` | `/api/admin/verify` | `organization` |
| `organization_reinstated` | `/api/admin/verify` | `organization` |
| `account_deactivated` | `/api/admin/accounts/status` | `user` |
| `account_reactivated` | `/api/admin/accounts/status` | `user` |
| `campaign_approved` | `/api/admin/campaigns/decision` | `campaign` |
| `campaign_rejected` | `/api/admin/campaigns/decision` | `campaign` |
| `campaign_returned` | `/api/admin/campaigns/decision` | `campaign` |
| `flag_created` | `/api/flags` | `flag` |
| `flag_resolved` | `/api/admin/flags/resolve` | `flag` |
| `flag_dismissed` | `/api/admin/flags/resolve` | `flag` |
| `content_hidden` | `/api/admin/flags/resolve` | `campaign` / `organization` |
| `settings_updated` | `/api/admin/settings` | `settings` |

The A-06 viewer reads this table (`/admin/audit`); all actions above are visible there.

## 6. Quick checks from a browser session

With the administrator signed in, the following should hold (DevTools → Console on any Wasl page):

```js
// no session: 401; signed-in non-admin: 403; fake id, admin: 404 — not 405/404-route-missing
fetch("/api/admin/accounts/status", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ userId: "00000000-0000-0000-0000-000000000000", action: "deactivate" }),
}).then((r) => r.status);

fetch("/api/admin/campaigns/decision", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ campaignId: "00000000-0000-0000-0000-000000000000", decision: "approve" }),
}).then((r) => r.status);
```

A `404` with a JSON body means the route exists and the id was not found. A `404` HTML page would
mean the route is in the wrong folder.

---

## 7. Flag routes (A-05)

### `POST /api/flags` — any signed-in user

```json
{ "entityType": "campaign", "entityId": "uuid", "reason": "The venue details look wrong." }
```

| Field | Values | Rules |
| --- | --- | --- |
| `entityType` | `request` · `campaign` · `organization` | required |
| `entityId` | target UUID (text in the table) | required; the target must exist and be visible |
| `reason` | text | 3–500 characters |

The target label is resolved and stored with the flag, so the admin queue does not depend on another
module's table. The request target is active: it accepts `open` or `partially_fulfilled` requests and
uses `request_number` as the label. A second open flag by the same user on the same content returns
`409 already_flagged`. `request_module_unavailable` is retained only as a compatibility fallback for a
database where migration `011_hospital_requests` has not been applied.

| Status | Meaning |
| --- | --- |
| `200` | `{ "ok": true, "id": "flag-uuid" }` |
| `400` | validation errors |
| `401` / `403` | not signed in / cross-origin |
| `404` | target not found |
| `409` | `not_visible`, `already_flagged`, or `request_module_unavailable` only if the request table is absent |

### `POST /api/admin/flags/resolve` — administrator

```json
{ "flagId": "uuid", "action": "hide", "reason": "Confirmed misleading venue." }
```

| Action | Effect |
| --- | --- |
| `hide` | A **campaign** is cancelled (`status = cancelled`, `cancelled_at`), an **organization** is suspended (`verification_status = suspended`, `status_reason`, a `verification_history` row), and a **request** is cancelled (`status = cancelled`, `cancelled_at`, `cancel_reason`) with a `request_history` row. All open flags on that content become `hidden`. A reason (≥ 3 characters) is required. The affected organizer/organization/hospital is notified. |
| `dismiss` | The flag becomes `dismissed`; the content is unchanged. Reason optional. |

Errors: `400` validation, `401`, `403`, `404`, `409` (`already_resolved`, `not_hideable`, or
`request_module_unavailable` only if the request table is absent). Audit: `flag_created`,
`flag_resolved` + `content_hidden`, or `flag_dismissed`.

---

## 8. `POST /api/admin/settings` — A-08

```json
{
  "matching": { "...": 0 },
  "monitoring": { "...": 0 },
  "areas": [{ "name_en": "Saddar", "name_ur": "صدر", "lat": 24.8607, "lng": 67.0011 }],
  "compatibility": { "donor_to_recipient": {}, "same_group_components": ["Platelets", "Plasma"] }
}
```

Administrator only. Validates distances (1–100 km), weights (0–1, together 1.00), recency/interval/
escalation ranges, low-stock and expiry windows, 1–100 unique areas with valid coordinates, and the
8-group compatibility matrix. All four `settings` rows are written in one transaction; `updated_by`/
`updated_at` are stamped and `settings_updated` is audited.

| Status | Body |
| --- | --- |
| `200` | `{ "ok": true }` |
| `400` | `{ "ok": false, "errors": [{ "field", "message" }] }` |
| `401` / `403` | not signed in / not an administrator / cross-origin |

The full JSON schema and validation ranges are in
[`src/lib/admin/settings.ts`](../../src/lib/admin/settings.ts); the form is
`src/components/forms/admin-settings-form.tsx`.
