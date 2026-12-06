# Member 3 - B-07 manual test cases (record a donation)

**Screen:** B-07 `/bank/record-donation` · **Requirement:** FR-DON-04 / A-19
**Executed:** 6 December 2026 against the merged Sprint 2 build · **7 / 7 pass**

| ID | Requirement | Steps | Expected result | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| TC-M3-B07-01 | FR-DON-04 | Log in as `bank@demo.wasl` and open `/bank/record-donation`. | Verified bank sees donor phone, donation date, the "only that a donation took place" note and Save. | Pass | `results/sprint2-record-donation-latest.txt` |
| TC-M3-B07-02 | FR-DON-04 | Enter the registered donor `+923009876543` and today's date; Save. | 200; the donation is stored and the donor's history shows a `recorded_by_org` row from the bank. | Pass | same |
| TC-M3-B07-03 | FR-DON-04 | Submit the same donor and date twice. | Second submission refused as already recorded. | Pass | same |
| TC-M3-B07-04 | DR-01 | Submit an invalid donor phone (`12345`). | Field error asks for the registered mobile number. | Pass | same |
| TC-M3-B07-05 | DR-01 | Submit a future donation date. | Field error: the date cannot be in the future. | Pass | same |
| TC-M3-B07-06 | DR-01 | Submit a non-existent donor number. | Field error: no registered donor has that number. | Pass | same |
| TC-M3-B07-07 | FR-ADM-01 | As a hospital, call `POST /api/bank/donations`. | 403; only a verified blood bank may record a bank donation. | Pass | same |
| TC-M3-B07-08 | FR-DON-04 | Open the donor's history after a successful record. | The bank's donation appears in the donor's history. | Pass | same |
