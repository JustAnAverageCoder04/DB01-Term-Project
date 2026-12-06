# Wasl — Sprint 2 Backlog

**Status:** Sprint 2 complete (6 December 2026) — all 71 cards are Done.

**Sprint:** Sprint 2 (two-week sprint) · **Sprint 1:** complete · **Final demo:** end of Sprint 2

**Sprint goal:** deliver the complete blood-request workflow — a verified hospital raises a blood request, blood banks are notified and offer or reserve units, matching donors are notified and respond, and the hospital records outcomes — together with request notifications, the consolidated administrator inventory dashboard, administrator reports and oversight, and the new delivery-date field on the hospital request screen. Every screen works in English and Urdu.

---

## 1. Team, modules and responsibilities

| Member | Modules | Responsibility |
| --- | --- | --- |
| **Member 1** | Module 14 + Module 17 | Request notifications (notification centre, channels, retries, lifecycle notices); the new delivery-date requirement, including the SRS, wireframes, tests and evidence updates. |
| **Member 2** | Module 15 + Module 16 | Consolidated inventory dashboard; administrator request and donation reports, flags and content hiding, audit log viewer, oversight queue and administrator settings. |
| **Member 3** | Module 11 + Module 12 | Broadcast open requests to blood banks; blood-bank offers and optional inventory reservations. |
| **Member 4** | Module 13 | Donor matching (compatibility, area distance, ranking), donor responses and privacy, availability and escalation. |
| **Member 5** | Module 10 | Hospital blood request creation and management: request form, confirmation, statuses, detail, editing, cancellation, my-requests list and expiry. |

## 2. Scope: what belongs to Sprint 2

### Included in Sprint 2

1. Hospital blood request creation and management (Module 10).
2. Broadcasting blood requests to relevant blood banks (Module 11).
3. Blood-bank offers and reservations (Module 12).
4. Donor matching and request-response coordination (Module 13).
5. Request-related notification workflows (Module 14).
6. Consolidated administrator inventory dashboard (Module 15).
7. Administrator reports and broader platform oversight (Module 16).
8. New requirement: delivery date on the hospital request screen (Module 17).

### Build order

1. **Wave 1 — request and notification foundation:** Module 10's request form, validation, request number and status core (Member 5) and Module 14's notification foundation (Member 1) start first.
2. **Wave 2 — the user-facing modules in parallel:** Module 11 + 12 (Member 3), Module 13 (Member 4), Module 15 + 16 (Member 2), and the rest of Module 10 (Member 5).
3. **Wave 3 — integration and new requirement:** Module 17 (delivery date, Member 1) after Module 10's request form is merged; then the final end-to-end walkthrough, regression, user manual update and submission.

### Group deliverable (all members)

**User Manual** for end users, covering the features delivered in Sprint 2. It is written by the whole group after all Sprint 2 module work is complete, so it is not part of any single member's cards; it appears on the board as one card under All members.

---

## 3. Complete module breakdown

Every module below states its owner and its Sprint 2 scope. One card per numbered sub-item, plus one tests card and one documentation card per member, plus the group User Manual card.

### Module 10 — Hospital Blood Request Creation and Management (Member 5)

*Sprint 2 status: Sprint 2*

- **10.1 Request creation form (H-03).** Hospital request form with blood group, component, units, urgency (Critical / Urgent / Planned), needed-by date and time, contact person, contact phone and an optional collection blood bank; note that no patient names or medical details are entered.
- **10.2 Request submission and validation.** Validate all mandatory fields and the needed-by time (must be in the future); create the request with a unique request number and status Open; block unverified hospitals; store the request and its first status-history entry.
- **10.3 Request confirmation and matching banks (H-04).** After submission, show the request number and the verified blood banks that currently report matching available units, with quantity, area and contact details; link to the request.
- **10.4 Request statuses and transitions.** Implement Open, Partially Fulfilled, Fulfilled, Cancelled and Expired; the hospital marks partial (with units received), fulfilled or cancelled (with reason); record every change with time and user; final statuses cannot change.
- **10.5 Request detail page (H-05).** Show the request summary, status, status history, urgency, needed-by time, contact details and the actions allowed by the current status; hospital only.
- **10.6 Request editing (H-06).** Allow the hospital to change quantity, urgency and needed-by time on an Open or Partially Fulfilled request; record the change and notify people who responded.
- **10.7 Request cancellation.** Allow the hospital to cancel an Open or Partially Fulfilled request with a reason; record it in history and notify responders and notified blood banks.
- **10.8 My requests list and filters (H-07).** List all of the hospital's requests, active requests separately from history, with status filter pills; closed requests leave the active list but remain available in history.
- **10.9 Request expiry handling.** Automatically mark an Open or Partially Fulfilled request Expired when its needed-by time passes; record the change and notify responders; expired requests leave active lists and searches.
- **10.10 Request visibility and restrictions.** Only the owning hospital sees its requests; verified blood banks see Open requests; donors see relevant Open requests; hidden or final requests are removed from active views; no patient information is displayed anywhere.
- **10.11 Offers and donor responses on H-05.** Show the blood-bank offers and the donors who responded Willing on the request detail, with contact details only after a donor responds Willing and outcome buttons for each responding donor.
- **10.12 Request demo data and end-to-end walkthrough.** Seed demo requests in each status plus offers and responses; walk through create → confirm → bank offer → donor response → outcome with the seeded accounts.

### Module 11 — Broadcasting Blood Requests to Blood Banks (Member 3)

*Sprint 2 status: Sprint 2*

- **11.1 Open requests visible to blood banks (B-06).** Every verified blood bank can see every Open and Partially Fulfilled request with hospital name, verified badge, blood group, component, units, urgency, needed-by time and area.
- **11.2 Matching-stock bank selection.** Identify the verified banks that currently hold available units for the requested blood group and component; exclude expired, unapproved, reserved and unverified stock.
- **11.3 New-request notifications to blood banks.** Notify the banks holding matching stock in the platform and by SMS where the bank enabled SMS; record the delivery status and avoid duplicate notices.
- **11.4 Request change and closure notifications.** Notify the banks that were notified when a request is edited, partially fulfilled, fulfilled, cancelled, expired or hidden, so they stop acting on an outdated need.
- **11.5 Bank request list details.** Show urgency, needed-by time, units and a 'matches my stock' indicator with the available quantity on the bank request list; provide filters and an empty state.
- **11.6 Broadcast demo data and integration checks.** Seed banks and requests that demonstrate matching stock, non-matching stock and a hidden request; verify the bank view and notifications end to end.

### Module 12 — Blood-Bank Offers and Reservations (Member 3)

*Sprint 2 status: Sprint 2*

- **12.1 Offer units from B-06.** Allow a verified blood bank to offer a number of units against an Open or Partially Fulfilled request from the bank request screen.
- **12.2 Offer validation and rules.** Validate the request is open and visible, the bank is verified, the offered units are positive and no more than the available stock, and the bank has no conflicting active offer.
- **12.3 Optional reservation and hold.** Allow the bank to reserve the offered units using the existing inventory reservation with the default six-hour hold period; record the reservation in the inventory movement history.
- **12.4 Reservation release and expiry.** Release reserved units when the offer is withdrawn, the request is closed or expired, or the hold expires; return the units to availability and record the release movement.
- **12.5 Hospital offer visibility (H-05).** Show the hospital the offering blood bank, units offered, units reserved, time and contact details on the request detail; update when the bank withdraws.
- **12.6 Offer notifications and demo data.** Notify the hospital when a new offer arrives; seed offers with and without reservations; verify offer, reservation and release end to end.

### Module 13 — Donor Matching and Request-Response Coordination (Member 4)

*Sprint 2 status: Done*

- **13.1 Karachi area distance matching.** Use the administrator-maintained Karachi area list and area centres to calculate distance between the hospital and the donor's area; no live location is used.
- **13.2 Blood-group compatibility.** Apply the compatibility table maintained by administrators; whole blood and red cells use the standard ABO/Rh table, platelets and plasma require the same blood group.
- **13.3 Matching eligibility.** A potential match is an Available donor with a compatible group, within the matching distance, with urgent-request notices enabled and no existing response to the request; Planned requests do not trigger matching.
- **13.4 Ranking and scoring.** Rank potential matches by proximity (60%) and time since the last recorded donation (40%), with the documented 180-day and minimum-interval rules; do not treat ranking as medical eligibility.
- **13.5 Matching execution and storage.** Run matching when a Critical or Urgent request is created or its urgency changes; store the matches, rank and score; show the hospital only the number of potential matches notified.
- **13.6 Donor home page (D-01).** Show the donor the relevant Open requests (compatible and within matching distance) with hospital verified status, urgency, needed-by time, distance and a link to respond; include Available toggle and campaign/profile links.
- **13.7 Donor response (D-02).** Allow a donor to respond Willing or Declined to a relevant Open request; show the request details and the statement that eligibility is decided by qualified medical staff.
- **13.8 Withdraw response.** Allow a donor to withdraw a Willing response while the request is still open; time-stamp every response and withdrawal.
- **13.9 Response privacy and contact reveal.** Do not show the donor's name, phone number or contact details before they respond Willing; after Willing, show them to the requesting hospital and the designated collection blood bank only.
- **13.10 Donor availability toggle.** Allow the donor to switch between Available and Not available; the change immediately affects eligibility for matching and new request notices.
- **13.11 Escalation of unmatched requests.** For an Urgent request still open after two hours with fewer willing donors than units needed, notify the next 50 potential matches; for a Critical request unmet after 30 minutes, extend the matching distance by 10 km and notify newly matched donors.
- **13.12 Donor matching demo data.** Seed donors with different blood groups, areas, availability, contact preferences and last-donation dates so matching, ranking, distance and privacy can be demonstrated.

### Module 14 — Request-Related Notification Workflows (Member 1)

*Sprint 2 status: Sprint 2*

- **14.1 Notification centre request categories and links.** Add request categories to the notification centre with unread counts, deep links to the request, donor request or bank request screen, and mark-one/all-read.
- **14.2 Request notification content (English and Urdu).** Every request notice contains blood group, component, hospital name with verification status, urgency, needed-by time, area and a respond link; no patient information; written in the recipient's preferred language.
- **14.3 Channel selection by urgency.** Critical: all matched donors on every enabled channel; Urgent: platform and SMS (WhatsApp where available) for selected donors; Planned: platform only; a channel the recipient turned off is never used.
- **14.4 Delivery status, retry and dedupe.** Record Sent / Delivered / Failed for each notification; retry failed SMS or WhatsApp up to three times within five minutes, then rely on the in-platform notification; do not send the same notification twice.
- **14.5 Lifecycle notifications.** When a request is edited, partially fulfilled, fulfilled, cancelled, expired or hidden, notify the donors and blood banks that were notified or responded.
- **14.6 Response and offer notifications to the hospital.** Notify the hospital when a donor responds Willing or Declined, withdraws a response, or a blood bank offers units; keep the hospital's notification centre unread count correct.

### Module 15 — Consolidated Administrator Inventory Dashboard (Member 2)

*Sprint 2 status: Sprint 2*

- **15.1 Aggregate inventory across verified banks.** Aggregate available units by blood group and component across all verified blood banks, including units nearing expiry and the number of banks holding each group/component.
- **15.2 A-01 dashboard page.** Administrator dashboard showing the consolidated inventory table by group and component with available and expiring quantities, last-updated time and an empty state.
- **15.3 Bank drill-down.** Allow the administrator to open a blood bank from a dashboard row and view that bank's inventory quantities and expiry information without allowing arbitrary stock edits.
- **15.4 Expiring and low-stock indicators.** Highlight groups/components with units approaching expiry and stock at or below the configured low-stock threshold.
- **15.5 Dashboard demo data and integration checks.** Seed multiple blood banks with different inventory so the consolidated totals and drill-down can be demonstrated.

### Module 16 — Administrator Reports and Broader Platform Oversight (Member 2)

*Sprint 2 status: Sprint 2*

- **16.1 Request report (A-07).** Administrator request report for a chosen date range: number of requests created, counts by status, urgency and hospital, and average time from creation to Fulfilled.
- **16.2 Donation activity report (A-07).** Administrator donation report: registered donors (total and by blood group), donor responses, recorded donations and campaigns by status; aggregate figures only, no donor personal details.
- **16.3 Flags and content hiding (A-05).** Allow users to flag a request, campaign or organization with a reason; show the administrator a flag queue, and allow Hide/cancel with a reason or Dismiss, notifying the affected organization where required.
- **16.4 Audit log viewer (A-06).** Administrator audit log viewer with time, user, action and details, filterable; includes verification decisions, account changes, campaign decisions, inventory movements, request status changes and administrator interventions.
- **16.5 Administrator settings (A-08).** Allow the administrator to change the compatibility table, matching distances, ranking weights, minimum interval, low-stock threshold, expiry warning windows, reservation hold period, escalation timings and Karachi area list; record every change in the audit log.
- **16.6 Oversight queue (FR-ADM-09).** Show registrations and campaigns awaiting review, how long each has waited and the number of unreviewed flags on the administrator overview.
- **16.7 Admin demo data and walkthrough.** Seed requests, responses, donations and flags so reports and oversight screens show meaningful data; walk through every administrator screen.

### Module 17 — Delivery Date on Blood Requests (new requirement) (Member 1)

*Sprint 2 status: Sprint 2*

- **17.1 SRS update.** Update the SRS to add the delivery date to the request data: amend FR-REQ-01 (field list), FR-REQ-08 (editable) and FR-NOT-08 (notification content), the UC-04 flow, DR-01 and the §4.1 request information; add a change log and export the updated SRS PDF.
- **17.2 Wireframe update.** Update wireframes H-03 (create request), H-06 (edit request) and H-05 (request detail) to show the delivery date field/display; update the wireframe document and issue revised sheets.
- **17.3 Delivery-date data model and validation.** Add the delivery date to the request table; validate that it is required, not in the past, and not after the needed-by date; accept edits only while the request is Open or Partially Fulfilled.
- **17.4 Request form and detail display.** Add the delivery date input to H-03 and H-06 with inline errors; show it on H-04 confirmation and H-05 detail; include it in the request API responses.
- **17.5 Delivery date in request notifications.** Include the delivery date in request-related notifications (new request to banks, donor match notices, change/closure notices) in English and Urdu.
- **17.6 Delivery-date tests, scripts and results.** Add unit tests and API-script checks for missing, past, today and after-needed-by delivery dates, edit rules and notification content; add manual cases and saved results.

---

## 4. Cards per member

One card per numbered sub-item of the modules a member owns, plus **one tests card** and **one documentation card** per member. There is one group-level card for the User Manual.

| Member | To Do | In Progress | Done | Total |
| --- | ---: | ---: | ---: | ---: |
| Member 1 | 0 | 0 | 14 | 14 |
| Member 2 | 0 | 0 | 14 | 14 |
| Member 3 | 0 | 0 | 14 | 14 |
| Member 4 | 0 | 0 | 14 | 14 |
| Member 5 | 0 | 0 | 14 | 14 |
| All members | 0 | 0 | 1 | 1 |
| **Total** | **0** | **0** | **71** | **71** |

> Progress updated on 4 December 2026: Member 4 is now 14/14 (Module 13). Member 2 is now 14/14 (the request report 16.1 and request hiding in
> 16.3 became active when Member 5 added the request table) and Member 5 is 14/14 (Module 10). The other
> rows still show the original plan.

## 5. Board: To Do

No cards remain in To Do. All Sprint 2 work is complete.

## 6. Board: In Progress

No cards are in progress.

## 7. Board: Done

All 71 cards, grouped by member.

### Member 1

- [x] Module 14 — 14.1 Notification centre request categories and links
- [x] Module 14 — 14.2 Request notification content (English and Urdu)
- [x] Module 14 — 14.3 Channel selection by urgency
- [x] Module 14 — 14.4 Delivery status, retry and dedupe
- [x] Module 14 — 14.5 Lifecycle notifications
- [x] Module 14 — 14.6 Response and offer notifications to the hospital
- [x] Module 17 — 17.1 SRS update
- [x] Module 17 — 17.2 Wireframe update
- [x] Module 17 — 17.3 Delivery-date data model and validation
- [x] Module 17 — 17.4 Request form and detail display
- [x] Module 17 — 17.5 Delivery date in request notifications
- [x] Module 17 — 17.6 Delivery-date tests, scripts and results
- [x] Tests and results for Modules 14 and 17
- [x] Documentation update for Modules 14 and 17

### Member 2

- [x] Module 15 — 15.1 Aggregate inventory across verified banks
- [x] Module 15 — 15.2 A-01 dashboard page
- [x] Module 15 — 15.3 Bank drill-down
- [x] Module 15 — 15.4 Expiring and low-stock indicators
- [x] Module 15 — 15.5 Dashboard demo data and integration checks
- [x] Module 16 — 16.1 Request report (A-07)
- [x] Module 16 — 16.2 Donation activity report (A-07)
- [x] Module 16 — 16.3 Flags and content hiding (A-05)
- [x] Module 16 — 16.4 Audit log viewer (A-06)
- [x] Module 16 — 16.5 Administrator settings (A-08)
- [x] Module 16 — 16.6 Oversight queue (FR-ADM-09)
- [x] Module 16 — 16.7 Admin demo data and walkthrough
- [x] Tests and results for Modules 15 and 16
- [x] Documentation update for Modules 15 and 16

### Member 3

- [x] Module 11 — 11.1 Open requests visible to blood banks (B-06)
- [x] Module 11 — 11.2 Matching-stock bank selection
- [x] Module 11 — 11.3 New-request notifications to blood banks
- [x] Module 11 — 11.4 Request change and closure notifications
- [x] Module 11 — 11.5 Bank request list details
- [x] Module 11 — 11.6 Broadcast demo data and integration checks
- [x] Module 12 — 12.1 Offer units from B-06
- [x] Module 12 — 12.2 Offer validation and rules
- [x] Module 12 — 12.3 Optional reservation and hold
- [x] Module 12 — 12.4 Reservation release and expiry
- [x] Module 12 — 12.5 Hospital offer visibility (H-05)
- [x] Module 12 — 12.6 Offer notifications and demo data
- [x] Tests and results for Modules 11 and 12
- [x] Documentation update for Modules 11 and 12

### Member 4

- [x] Module 13 — 13.1 Karachi area distance matching
- [x] Module 13 — 13.2 Blood-group compatibility
- [x] Module 13 — 13.3 Matching eligibility
- [x] Module 13 — 13.4 Ranking and scoring
- [x] Module 13 — 13.5 Matching execution and storage
- [x] Module 13 — 13.6 Donor home page (D-01)
- [x] Module 13 — 13.7 Donor response (D-02)
- [x] Module 13 — 13.8 Withdraw response
- [x] Module 13 — 13.9 Response privacy and contact reveal
- [x] Module 13 — 13.10 Donor availability toggle
- [x] Module 13 — 13.11 Escalation of unmatched requests
- [x] Module 13 — 13.12 Donor matching demo data
- [x] Tests and results for Module 13
- [x] Documentation update for Module 13

### Member 5

- [x] Module 10 — 10.1 Request creation form (H-03)
- [x] Module 10 — 10.2 Request submission and validation
- [x] Module 10 — 10.3 Request confirmation and matching banks (H-04)
- [x] Module 10 — 10.4 Request statuses and transitions
- [x] Module 10 — 10.5 Request detail page (H-05)
- [x] Module 10 — 10.6 Request editing (H-06)
- [x] Module 10 — 10.7 Request cancellation
- [x] Module 10 — 10.8 My requests list and filters (H-07)
- [x] Module 10 — 10.9 Request expiry handling
- [x] Module 10 — 10.10 Request visibility and restrictions
- [x] Module 10 — 10.11 Offers and donor responses on H-05
- [x] Module 10 — 10.12 Request demo data and end-to-end walkthrough
- [x] Tests and results for Module 10
- [x] Documentation update for Module 10

### All members

- [x] User Manual for end users covering the Sprint 2 features (write after all Sprint 2 work is complete)

## 8. Trello board

Import **`docs/trello-board-sprint-2.json`** into Trello to create the matching board. It contains the three lists (To Do, In Progress, Done) and the **71 cards** in the same order as section 5. Do not add, rename or delete cards or lists; move cards between lists as work progresses. The board name is **Wasl — Sprint 2**.

