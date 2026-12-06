# Wasl User Manual — Administrator

**For:** the Wasl platform administrator.
**Covers:** verifying organizations (A-02), managing accounts (A-03), reviewing campaigns (A-04),
the inventory dashboard (A-01), flags and content hiding (A-05), the audit viewer (A-06), reports
(A-07) and administrator settings (A-08).

---

## 1. Signing in

1. Open the Wasl website and sign in with the administrator account
   (`admin@wasl.pk` in the demo — there is no public administrator registration).
2. You land in the **Administration** area. The menu underneath the header is:
   **Inventory · Reports · Verify organizations · Campaign review · Flags + hide content ·
   Accounts · Audit log · Settings + areas**.
3. The top bar has the language switch (English / اردو), the notification bell and your profile
   menu (with **Log out**).

Only **Verify organizations**, **Campaign review**, **Accounts**, **Inventory**, **Reports**, **Flags +
hide content**, **Audit log** and **Settings + areas** are available; all are working administrator
screens.

---

## 2. Verify organizations (`/admin/verifications`)

Use this screen to review a new hospital, blood bank or donation organization and to suspend or
reinstate an existing one.

### Find a registration
1. Open **Verify organizations**.
2. Use the **Pending** tab for registrations waiting for a decision, or **All** to see every
   organization and its current status.
3. Type in the search box (organization name, licence number, representative or official e-mail)
   and/or choose an **Organization type**, then press **Search**. Empty the search and choose
   **All types** to restore the full list.

### Read the details
Select an organization in the queue. The right-hand panel shows:

* address, official phone, official e-mail, licence number and representative;
* the supporting document(s) with their size — press one to open it (only the administrator and
  the submitting organization may open it);
* the **History** of every decision with the administrator's name, date, time and reason;
* how long the registration has been waiting and how many documents it attached.

### Make a decision
The buttons depend on the current status:

| Current status | Buttons | What happens |
| --- | --- | --- |
| **Pending** | **Approve** | Status becomes **Verified**; the organization can use its operational screens. |
| **Pending** | **Reject + reason** | Status becomes **Rejected**. A reason is required and is shown to the applicant. |
| **Verified** | **Suspend** | Status becomes **Suspended**; the organization immediately loses operational access. A reason is required. |
| **Suspended** | **Reinstate** | Status returns to **Verified** and access is restored. |
| **Rejected** | — | The organization can re-apply from its own status screen; it then returns to Pending. |

A rejection or a suspension without a reason is refused with a message under the buttons. Every
decision is stored in the history and the applicant is notified in the platform (and by SMS to the
official phone when the messaging provider is configured). The message at the bottom reminds you
that the applicant sees the new status after logging in.

---

## 3. Accounts (`/admin/accounts`)

Use this screen to deactivate an account that must be blocked, and to reactivate it later.

### Find an account
1. Open **Accounts**.
2. Choose **All**, **Organizations** or **Donors**.
3. Type a name, e-mail, phone or organization name and press **Search**.
   The phone search accepts the number with or without the country code (`0300…` and
   `+92300…` both work). The line above the list shows how many accounts match.

Each row shows the account name, its role, **Active** or **Deactivated**, the e-mail or phone, the
organization and its verification badge, and the join date. Your own account is marked
"This is your own account".

### Deactivate or reactivate
Press **Deactivate** on an active account or **Reactivate** on a deactivated one. The list refreshes
and the status badge changes.

* **Deactivate** signs the person out immediately and refuses their next login. Their sessions are
  deleted, so a browser that was already signed in stops working on the next page.
* **Reactivate** restores the account and the person can log in again.
* You **cannot deactivate your own account** (the button is replaced by a note, and the server
  refuses it as well).
* You **cannot deactivate the last active administrator** — the platform always keeps one working
  administrator login.
* Deactivating an already deactivated account, or reactivating an active one, is refused.
* Every change is written to the audit log with you as the actor.

---

## 4. Campaign review (`/admin/campaigns`)

Use this screen to review the blood drives that verified organizers have submitted.

1. Open **Campaign review**. The queue lists campaigns in **Pending approval**, oldest first, with
   the organizer and how long it has been waiting.
2. Select a campaign. The details show the title and description in your current language, the
   organizer with its **Verified** badge, the start and end (Karachi time), venue, area, target
   blood groups and the campaign status.
3. Choose one action:

| Button | Result |
| --- | --- |
| **Approve** | The campaign becomes **Approved**; the organizer is notified, donors can see it, and matching donors may receive a campaign notice. |
| **Reject + reason** | The campaign becomes **Rejected**. A reason is required and is sent to the organizer. |
| **Return for change** | The campaign goes back to **Draft** with your reason, so the organizer can edit and resubmit it. |

A rejection or return with an empty (or shorter than 3 characters) reason is refused with a message
under the buttons. Only a campaign that is still **Pending approval** can be reviewed; if it was
already handled, the page shows "This campaign has already been reviewed." and no change is made.

A notification failure never cancels a decision — the decision is saved and the audit entry is
written first.

---

## 5. Language and layout

The language switch in the header changes the whole application between English and Urdu. Urdu is
right-to-left and the layout mirrors; your choice is remembered after signing in again. The demo
screens work at phone width (360 px) without horizontal scrolling.

---

## 6. What is available now

| Menu | Screen | What it does |
| --- | --- | --- |
| **Inventory** | A-01 consolidated inventory dashboard | Approved stock of every verified blood bank, expiring and low-stock indicators, bank drill-down |
| **Verify organizations** | A-02 | Approve / reject / suspend / reinstate and read each organization's documents and history |
| **Campaign review** | A-04 | Approve / reject / return submitted campaigns |
| **Flags + hide content** | A-05 | Read user reports and hide/cancel the content or dismiss the report |
| **Accounts** | A-03 | Search accounts and deactivate/reactivate them |
| **Audit log** | A-06 | Every recorded action, filterable |
| **Reports** | A-07 | Request, donation-activity and inventory aggregates |
| **Settings + areas** | A-08 | Matching, monitoring, compatibility and Karachi area values |

The request report and request flags use the hospital request module (Module 10). Hiding a flagged
request cancels it and tells the hospital.

---

## 7. Inventory dashboard (`/admin`)

* The top block **Waiting for you** shows how many registrations, campaigns and flags are waiting,
  how long the oldest has waited, and links straight to the queue.
* **Consolidated inventory** is one row per blood group + component across every verified blood
  bank. *Available* is approved, unexpired stock minus active reservations; *Expiring* uses the
  warning windows from **Settings** (platelets 2 days, whole blood / red cells 7 days, plasma 30).
* A row with a **Low stock** badge is at or below the default threshold in **Settings**; **Expiring**
  means some of its units are inside the warning window.
* Open the **banks** count to see which banks hold that group/component. The **Blood banks** table
  below lists every bank with a **View** link.
* A bank page shows its area, address, phone, totals and every batch (units, reserved, available,
  testing status, expiry). It is **read-only**: the administrator cannot change a bank's stock.

## 8. Flags + hide content (`/admin/flags`)

1. Open **Flags queue**. Each report shows what was reported, the user's reason, who reported it and
   when.
2. Type a **reason** and press **Hide/cancel** to remove the content:
   * a **campaign** is cancelled and its organizer is notified;
   * an **organization** is suspended and its decision is added to its verification history;
   * a **request** will be cancelled when the request module is merged.
3. Or press **Dismiss** to close the report without changing the content.
4. Hiding requires a reason of at least three characters; dismissing does not.

## 9. Audit log (`/admin/audit`)

* The table shows time (PKT), user and role, action, details and IP, newest first.
* Filter by **text**, **action**, **role**, **From** and **To**, then press **Search**. The action
  list is built from the actions that actually exist in the log.
* Use **Previous / Next** for older entries. Every verification, account, campaign, flag and
  settings action appears here.

## 10. Reports (`/admin/reports`)

* Choose **From** and **To** (Karachi dates) and press **Apply**; the default is the last 30 days.
* **Requests** — requests created, fulfilled, average hours to fulfil, and counts by status, urgency
  and hospital (from the hospital request module).
* **Donation activity** — registered donors (total and by blood group), recorded donations, campaign
  interest, campaigns by status, and donor responses once the matching module is merged.
* **Inventory** — batches, units, expiring units, low-stock rows and batches by status.
* The dashed note reminds you that reports are **aggregate only**: no donor names or phone numbers.

## 11. Settings + areas (`/admin/settings`)

Change values without a software update. **Save settings** writes all sections together.

* **Matching and escalation** — critical / urgent / campaign distances, proximity and recency
  weights (must total 1.00), recency cap, minimum notification interval, escalation timing/batch,
  distance extension and reservation hold.
* **Monitoring** — default low-stock threshold, the four expiry warning windows, alert repeat and
  evaluation interval.
* **Compatibility** — tick the recipient groups each donor group may give to. Whole blood and red
  cells use this table; platelets and plasma require the same group.
* **Karachi areas** — add/remove areas, edit the English and Urdu names and the coordinates.
* **Save settings** is audited. Invalid values are refused with the field names shown.

---

## 12. Problems and common questions

| Message / situation | Meaning and what to do |
| --- | --- |
| "No registrations are waiting." | Nothing is Pending. Open the **All** tab to see verified/rejected/suspended organizations. |
| "No campaign is waiting for review." | No campaign is in Pending approval; the organizer must submit one first. |
| "This campaign has already been reviewed." | Another administrator (or an earlier click) already decided it; nothing was changed. |
| "You cannot deactivate your own account." | Self-deactivation is blocked so you cannot lock yourself out. Ask another administrator. |
| "The last active administrator cannot be deactivated." | Create or reactivate a second administrator first. |
| A deactivated user says they cannot log in. | Expected. Press **Reactivate** on their row; they can log in again. |
| A document link says forbidden. | Only the administrator and the organization that uploaded the document may open it. |
| Searching `0300` returns many accounts. | Phone search is a *contains* search; all demo numbers begin `0300`. Type more digits or the full number. |
| The request report or a request flag is unavailable. | Confirm migration `011_hospital_requests` has been applied (`pnpm db:seed`). The normal migrated database has the request table and both features are active. |
| A settings save is refused. | One of the values is outside its range, an area name is duplicated, or the weights do not add up to 1.00; the field names are shown. |

---

## 13. Quick verification checklist

1. Open a Pending registration, search for it by name, reject it with a reason, then approve it and
   check the history shows both decisions.
2. Search an account by its local phone number, deactivate it, try to log in with it (refused), then
   reactivate it.
3. Open the campaign in Pending approval and try **Reject + reason** with an empty reason (refused),
   then with a reason (accepted). Reset the demo data to test **Return for change** and **Approve**
   again.
4. On **Inventory**, check the totals and expiring/low-stock badges, open a bank and confirm there is
   no edit control.
5. On **Flags**, open the seeded report, dismiss one and hide another; check the organizer
   notification and the **Audit log** entries.
6. On **Reports**, change the date range and switch all three tabs; on **Settings**, change one value,
   save, and confirm the audit entry.
7. Switch to اردو and repeat one check on each screen; the layout must mirror.

Demo data is restored with:

```powershell
pnpm db:reset
pnpm db:seed
```
