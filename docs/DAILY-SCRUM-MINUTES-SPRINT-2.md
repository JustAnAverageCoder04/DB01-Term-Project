# Wasl - Sprint 2 Daily Scrum Minutes

**Project:** Wasl - Blood Donation and Coordination Platform for Karachi
**Sprint:** Sprint 2 · **Dates:** 28 November - 6 December 2026
**Team:** Member 1 - Tehreem (Modules 14 + 17), Member 2 (Modules 15 + 16), Member 3 (Modules 11 + 12),
Member 4 (Module 13), Member 5 (Module 10)
**Format:** short daily stand-ups of 20-25 minutes. The five minuted check-ins are below; most other days
used a quick update on the team chat. Durations are approximate.

**Attendance:** all five members attended all five meetings.

| # | Date | Time (PKT) | Duration | Focus |
| --- | --- | --- | --- | --- |
| 1 | Sat, 28 Nov 2026 | 11:00 | ~25 min | Sprint 2 planning and module assignment |
| 2 | Mon, 30 Nov 2026 | 15:00 | ~20 min | Foundation sync: request schema + notification foundation |
| 3 | Wed, 2 Dec 2026 | 12:30 | ~20 min | Progress sync and delivery-date integration |
| 4 | Fri, 4 Dec 2026 | 16:00 | ~25 min | Integration review and defect triage |
| 5 | Sun, 6 Dec 2026 | 10:00 | ~20 min | Sprint review and submission preparation |

---

## Meeting 1 - Sprint planning and module assignment

**Sat, 28 Nov 2026 · 11:00 · ~25 min · all five members**

- Agreed the Sprint 2 goal: the complete blood-request loop, notifications, and administrator
  dashboard/reports/oversight.
- Assigned modules from the Sprint 2 backlog: Member 1 - Modules 14 + 17; Member 2 - Modules 15 + 16;
  Member 3 - Modules 11 + 12; Member 4 - Module 13; Member 5 - Module 10.
- Agreed the build order: request/notification foundation first, then the remaining modules, with the
  delivery-date requirement completed as Module 17.
- Confirmed the working rules from Sprint 1: one branch per member, PR into `main`, tests/typecheck/build
  green before merge, wireframes as the UI contract, English + Urdu for every screen.

**Decisions:** the new delivery date is a separate Module 17 owned by Member 1; the M1 SRS/wireframe
updates land before the request screens are finalised.
**Actions:** Member 5 starts the request schema; Member 1 starts the SRS v1.2/wireframe amendment and the
Module 14 foundation; Members 2-4 start their modules against the agreed contract.
**Blockers:** none.

## Meeting 2 - Foundation sync

**Mon, 30 Nov 2026 · 15:00 · ~20 min · all five members**

- Member 5 reported the request schema and hospital request screens taking shape.
- Member 1 reported the Module 14 notification foundation and the SRS v1.2/wireframe amendment.
- Member 2 started the administrator dashboard/flags/reports groundwork; Member 3 started the bank
  request broadcast and offers; Member 4 started donor matching.
- Agreed the notification payload between the request modules and Module 14 (request number, group,
  component, units, urgency, needed-by, delivery date, area, link).

**Decisions:** request modules call the Module 14 service; notification failures never roll back a request.
**Actions:** Member 5 wires the notification triggers; Member 1 closes the delivery-date documentation.
**Blockers:** none.

## Meeting 3 - Progress sync and delivery-date integration

**Wed, 2 Dec 2026 · 12:30 · ~20 min · all five members**

- Member 5: request creation, confirmation, detail, editing and status actions in progress.
- Member 3: bank request list, offers and reservations in progress.
- Member 4: matching rules and D-01/D-02 in progress.
- Member 2: dashboard, flags, audit viewer and reports in progress.
- Member 1: Module 14 service wired into the request modules; SRS v1.2 and revised wireframes added.
- Delivery date added to H-03/H-04/H-05/H-06 and carried into notifications.

**Decisions:** the delivery date is required, date-only, today-or-later and not after the needed-by date;
it is informational and does not change urgency or matching.
**Actions:** each member finishes their screens and tests; Member 1 verifies delivery date and
notification content end to end.
**Blockers:** none.

## Meeting 4 - Integration review and defect triage

**Fri, 4 Dec 2026 · 16:00 · ~25 min · all five members**

- Reviewed the complete request flow: H-03 create -> B-06 broadcast -> offers/reservations -> D-01/D-02
  matching and responses -> H-05 detail and outcomes -> closure notifications.
- Fixed integration issues found during the review: notification dedupe, request status-history
  timestamps, and the delivery-date display on the confirmation/detail pages.
- Verified that the hospital sees donor contact only after a Willing response and that no patient
  information appears in requests or notifications.

**Decisions:** feature freeze; only fixes, tests and documentation until submission.
**Actions:** each member runs their tests and records results; Member 1 runs the Module 14/17
verification; Member 5 adds the final request screenshots.
**Blockers:** none.

## Meeting 5 - Sprint review and submission preparation

**Sun, 6 Dec 2026 · 10:00 · ~20 min · all five members**

- Confirmed all Sprint 2 work is merged on `main` and the repository is clean.
- Verification from a clean seeded database: **559/559 unit tests**; hospital requests **131/131**;
  donor matching **82/82**; API lifecycle **29/29**; inventory **38/38**; campaigns **109/109**; search
  **34/34**; typecheck clean; production build compiled.
- Confirmed the delivery-date requirement is documented in SRS v1.2, the revised wireframes and the
  manual test cases, and implemented in the request screens and notifications.
- Agreed the submission package: Sprint 2 backlog, final Trello board, these minutes, test cases and
  scripts, test results, Git repository link and the updated User Manual.

**Decisions:** the sprint is complete; backlog and board move to Done.
**Actions:** Member 1 finalises the board/backlog, README/evidence and pushes the submission commit;
everyone checks their evidence and prepares to present their module.
**Blockers:** none.

*Minutes recorded by Member 1 (Tehreem) and confirmed by the team.*
