# Wasl — SRS v1.2 amendment (Sprint 2)

**Base:** `docs/source/Wasl-SRS-v1.1.pdf` (18 October 2026)
**Amendment:** v1.2 — blood delivery date on hospital requests
**Date:** 28 November 2026 · **Owner:** Member 1 · **Sprint 2 module:** Module 17
**Documents:** [`Wasl-SRS-v1.2.docx`](source/Wasl-SRS-v1.2.docx) ·
[`Wasl-SRS-v1.2.pdf`](source/Wasl-SRS-v1.2.pdf)

> The v1.2 amendment changes only the items below; every other section remains as in SRS v1.1.

## Change log

| Item | Change |
| --- | --- |
| **FR-REQ-10** (new) | A verified hospital must give a requested delivery date on a blood request. Date-only, required, not before today (Karachi) and not after the needed-by date; editable only while Open/Partially Fulfilled; shown on the request, to matching banks and to relevant donors; does not change urgency, matching or status. |
| FR-REQ-01 | Blood-request field list now includes the requested delivery date; creation validation extended. |
| FR-REQ-08 | Delivery date is editable together with quantity, urgency and needed-by time, with change recording and responder notification. |
| FR-NOT-08 | Request notifications include the requested delivery date. |
| UC-04 | Main-flow step 1 includes the requested delivery date. |
| DR-01 | Data-integrity rule extended: the delivery date is not in the past and not after the needed-by date. |
| §4.1 | Blood-request information includes the requested delivery date. |
| §4.2 | Note added: the delivery date does not add a status or change the A-14 transitions. |

## Affected wireframes

H-03 (create request), H-04 (confirmation), H-05 (request detail) and H-06 (edit/cancel) are revised in
[`Wasl-Wireframes-Sprint2-Amendment.pdf`](source/Wasl-Wireframes-Sprint2-Amendment.pdf); see
[`WIREFRAMES.md`](WIREFRAMES.md) for the updated screen notes.

## Tests and traceability

- Manual cases: [`tests/member-1/SPRINT-2-MANUAL-TEST-CASES.md`](../tests/member-1/SPRINT-2-MANUAL-TEST-CASES.md)
  (TC-M1-S2-17-001…012; **12/12 Pass**, 6 December 2026).
- Traceability: [`TRACEABILITY-SPRINT-2.md`](TRACEABILITY-SPRINT-2.md).
- Automated tests: `scripts/verify-requests.mjs` 131/131 (delivery-date validation, edit rules, final-state lock, H-04 display); `tests/member-1/unit/request-notifications.test.ts` 25/25 (notification content incl. delivery date); whole suite 559/559. Results: [`tests/member-1/SPRINT-2-RESULTS.md`](../tests/member-1/SPRINT-2-RESULTS.md).
