# Member 3 — Sprint 2 manual test cases (Modules 11 + 12)

Browser cases for the blood-bank request list and offers. **Result: 12 / 12 Pass**,
executed by Member 3 on 5 December 2026 against the local app.

Setup: log in as `bank@demo.wasl` / `WaslDemo#2026` at http://localhost:3000.
The seed creates demo requests (REQ-2026-0001…0006). If the bank has no matching stock,
add a batch first (for example `O−` · `Red blood cells` · `6` · Approved · next week).

| ID | Requirement | Steps | Expected | Result |
| --- | --- | --- | --- | --- |
| S2-M3-01 | 11.1 | Open **Open requests**. | Only Open / Partially fulfilled requests; Critical first, then Urgent, then Planned; hospital name with ✓, area, needed-by, units, request number. Fulfilled/Cancelled/Expired never appear. | Pass |
| S2-M3-02 | 11.2 | Add an approved O− red-cell batch, reload **Open requests**. | The O− requests show **"Matches my stock: N units"**; A+ platelets shows its own number; a group with no stock shows **"No matching stock"**. | Pass |
| S2-M3-03 | 11.5 | Click **All**, **Matches my stock**, **Critical & Urgent**. | Each filter narrows the list; the empty state appears when nothing matches. | Pass |
| S2-M3-04 | 12.1 | On a matching request press **Offer units**, enter 2, leave the batch empty, **Send offer**. | Row shows *Your offer: 2 units*; no stock is held. | Pass |
| S2-M3-05 | 12.2 | Try a second offer on the same request. | Refused: "You already have an active offer on this request." | Pass |
| S2-M3-06 | 12.2 | Try to offer more units than your whole stock for that group/component. | Refused: "You cannot offer more units than you have available." Offering *more than the request needs* is allowed (e.g. 4 against a 2-unit request). | Pass |
| S2-M3-07 | 12.3 | Offer 2 units and reserve 2 from one of your batches; then open that batch. | Offer row shows *2 reserved*; batch shows **Available 5, Reserved 2, Units held 7** (units held does not change); history has `Reserved −2`. | Pass |
| S2-M3-08 | 12.4 | Press **Withdraw** on the offer. | Offer disappears; batch Available returns, Reserved 0; history has `Reservation released +2`. | Pass |
| S2-M3-09 | 12.5 | Offer 2 units (reserve 2), then log in as `hospital@demo.wasl`, open that request (H-05). | "Bank offers" lists Karachi Blood Bank ✓, "2 unit(s) offered, 2 reserved", time and phone. | Pass |
| S2-M3-10 | 12.6 | As the hospital, cancel that request; back as the bank reload **Open requests**. | The offer is gone and the held units are released. | Pass |
| S2-M3-11 | 12.6 | As the hospital, check the bell after a bank offers. | A "Blood bank offer" notification is present. | Pass |
| S2-M3-12 | 9.1 / 9.4 | Switch to Urdu and narrow the window to ~400 px. | List, filters and offer form are translated and stack without sideways scrolling. | Pass |

## Notes for the runner

- A fresh `npm run db:reset && npm run db:seed` creates 6 demo requests, inventory for
  both banks, and **one demo offer** (no reservation) so H-05 is not empty.
- The bank's offer list only shows **live** offers; withdrawn/released rows stay in the
  database as history for the hospital's page.
- Do not run `npm run db:migrate` / `db:seed` while `npm run dev` is running — stop the
  server first (single-writer PGlite database).
