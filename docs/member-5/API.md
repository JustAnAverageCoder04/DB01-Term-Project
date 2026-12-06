# Member 5 — Hospital request API (Module 10)

All routes need a signed-in user whose role is `hospital` with a **verified** organization. Order of checks:
same-origin (non-GET) → session → role/verified → request id → validation → action → audit.
Errors: `401` no session, `403` wrong role, unverified organization or cross-origin write, `404` request not
found **or not yours** (or malformed id), `400` validation, `409` request is closed.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/hospital/requests?status=<filter>` | List. Filter: `all` (default, also for unknown values), `open`, `partially_fulfilled`, `fulfilled`, `cancelled`, `expired`. Runs the expiry sweep. Returns `{ ok, filter, total, active, history }` |
| POST | `/api/hospital/requests` | Create (H-03). `201 { ok, id, requestNumber, redirect: "/hospital/requests/<id>/match" }` |
| GET | `/api/hospital/requests/[id]` | Detail: `{ ok, request, history, offers, willingDonors }` |
| PATCH | `/api/hospital/requests/[id]` | Edit (H-06): `units, urgency, neededBy, deliveryDate, reason?`. `200`, `400`, `409` |
| POST | `/api/hospital/requests/[id]/status` | `{ action: "partial", unitsReceived }`, `{ action: "fulfilled" }`, `{ action: "cancel", reason }`. `200 { ok, status, request, redirect }` |
| POST | `/api/hospital/requests/[id]/outcome` | `{ donorId, outcome: contacted | donated | did_not_donate }` for a donor who responded Willing |

Create body:

```json
{ "bloodGroup": "O-", "component": "Red blood cells", "units": 4, "urgency": "Critical",
  "neededBy": "2026-12-10T10:00", "deliveryDate": "2026-12-08",
  "contactPerson": "Dr Ayesha Khan", "contactPhone": "+923001234567", "collectionBankId": "" }
```

`neededBy` is Karachi local time. Validation errors: `{ "errors": [ { "field": "deliveryDate", "message": "afterNeededBy" } ] }`.

Member 2's routes used with requests: `POST /api/flags` (`entityType: "request"`), `POST /api/admin/flags/resolve`
(`hide` cancels the request and notifies the hospital).
