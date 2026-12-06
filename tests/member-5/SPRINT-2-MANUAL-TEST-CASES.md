# Member 5 — Sprint 2 manual test cases (Module 10)

Setup: `pnpm db:reset && pnpm db:seed && pnpm dev`. Hospital `hospital@demo.wasl` / `WaslDemo#2026`.
Each case: do the steps, compare with **Expected**. Automated equivalents are in `request-rules.test.ts` and
`scripts/verify-requests.mjs`.

| ID | Screen | Steps | Expected |
| --- | --- | --- | --- |
| M10-01 | H-03 | Open `/hospital/requests/new` | Fields: group, component, units, urgency buttons, needed by, delivery date, contact person, phone, collection bank; "no patient names" note; Submit request and Cancel |
| M10-02 | H-03 | Press Submit with everything empty | An error under every required field; nothing saved |
| M10-03 | H-03 | Units 0, then 101, then 2.5 | "Enter a whole number of units from 1 to 100" each time |
| M10-04 | H-03 | Needed-by in the past | Needed-by error |
| M10-05 | H-03 | Delivery date yesterday | Delivery date "cannot be in the past" |
| M10-06 | H-03 | Delivery date the day after needed-by | "cannot be after the needed-by date" |
| M10-07 | H-03 | Delivery date same day as needed-by | Accepted |
| M10-08 | H-03 | Phone `123` | Phone error; `0300 1234567` is accepted and shown as +92 300 1234567 |
| M10-09 | H-03 | Valid form, Critical | Lands on H-04 with REQ-YYYY-NNNN |
| M10-10 | H-04 | Read the page | Request number, summary incl. delivery date, matching banks, donor line, View request |
| M10-11 | H-04 | Make a **Planned** request | Page says planned requests do not alert donors |
| M10-12 | H-05 | View request | Information incl. delivery date, offers, donors, actions, history, Report |
| M10-13 | H-05 | Mark partially fulfilled with 1 | Status Partially fulfilled, 1 received, history row |
| M10-14 | H-05 | Mark partial with 0, with all units, with a lower number than received | Each refused with a message |
| M10-15 | H-05 | Mark fulfilled, confirm | Status Fulfilled; action buttons disappear |
| M10-16 | H-06 | Edit units and urgency, add a reason | Saved; history shows "edited" |
| M10-17 | H-06 | Lower units to what was already received | "Units must be more than the units already received" |
| M10-18 | H-06 | Change only the quantity of a request whose delivery date is today | Saved (unchanged date not re-checked) |
| M10-19 | H-06 | Cancel with no reason; then with "ab"; then "Blood received elsewhere" | First two refused; third cancels |
| M10-20 | H-06 | Open the edit page of a closed request | The page shows no form (the request is closed) |
| M10-21 | H-07 | Open My requests | Active (most urgent first) and History sections |
| M10-22 | H-07 | Tap each pill | List shows only that status; All shows both sections |
| M10-23 | H-07 | `?status=bogus` in the URL | Shows All |
| M10-24 | H-01 | Open the dashboard | Real active requests listed; My requests link works |
| M10-25 | Expiry | Seeded expired request | In History as Expired |
| M10-26 | Privacy | Log in as another hospital / bank / donor and open a request URL | Not found or redirected; a bank gets 403 from the API |
| M10-27 | Flag | As a bank/donor press Report on an H-05 page (via the API) | One report per person; duplicate refused |
| M10-28 | Admin | Admin hides the flagged request with a reason | Request becomes Cancelled with that reason; hospital gets a notification; A-07 counts it |
| M10-29 | Urdu | Switch to Urdu on H-03, H-05, H-07 | Urdu labels, right-to-left layout, no English fallbacks |
| M10-30 | Demo | List the seed requests | One in each status, wireframe request REQ-YYYY-0001 (O-, Red blood cells, Critical, 4 units) |
