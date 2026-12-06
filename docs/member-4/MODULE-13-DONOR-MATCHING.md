# Module 13 — Donor matching and request-response coordination (Member 4, Sprint 2)

**Screens:** D-01 `/donor`, D-02 `/donor/requests/[id]` · **Requirements:** FR-DON-07…13, FR-NOT-01…03, FR-NOT-11
**Code:** `src/lib/matching/rules.ts` (pure rules), `src/lib/matching/data.ts` (database), `src/app/api/donor/requests/**`, `src/app/api/donor/availability`

## 1. What it does (plain words)
When a hospital creates a **Critical** or **Urgent** request, Wasl finds donors who could help, ranks them, tells the best ones, and lets any relevant donor answer. A donor's details are shared only after they say **Willing**.

## 2. The rules (13.1–13.5)
| Rule | What the code does |
| --- | --- |
| Potential match (FR-DON-07) | donor is **Available**, group compatible, within distance, **urgent notices on**, account active, **no response yet**. Planned requests never match. |
| Compatibility (13.2, FR-DON-08) | the administrator's table (A-08). Whole blood and red cells follow it; platelets and plasma need the **same** group. |
| Distance (13.1, FR-DON-09) | straight-line distance between **area centres** (no live location). **30 km Critical, 15 km Urgent.** |
| Score (13.4, FR-DON-10) | **60% proximity + 40% recency.** Proximity = 1 − distance ÷ limit. Recency = days since last donation ÷ 180, capped at 1 (never donated = 1). Weights come from A-08. |
| Minimum interval (13.3) | last donation under **90 days** ago: the donor is stored as a match but **not notified**; they still see the request and can answer. |
| Order | score high to low, then nearer, then donor id (always the same order). |
| Wording (FR-DON-11) | only "potential match"; the sentence "eligibility is decided by qualified medical staff" is on D-01 and on every state of D-02. Nothing says eligible, fit or approved. |

## 3. Running it (13.5)
* A request is matched right after it is created, and again after an edit (for example Planned → Urgent). Already-notified donors are never told twice.
* Matches are stored in `request_matches` with rank, score, proximity, recency and distance.
* **Critical:** every non-suppressed match is notified. **Urgent:** the top 50.
* A donor is notified through Module 14 (`notifyDonorsOfMatch`, which honours the donor's channels).
* The hospital sees **only a number** (donors notified) on H-04.

## 4. Donor screens (13.6–13.8)
**D-01 Home:** "Available" checkbox (saves at once), the relevant Open requests (compatible and in range, **whether or not the donor was notified**) as `group · urgency · hospital · N km` with the hospital's Verified mark and the needed-by time, the donor's own answer if any, Campaigns button, Profile and History links.
**D-02 Request:** `group component · units · hospital by time`, urgency, hospital and distance, the eligibility sentence, then **I'm willing / Decline** (and **Withdraw** after Willing). Closed requests show "no longer open" and no buttons.

Allowed answers: Willing from none, Declined or Withdrawn; Declined from none or Withdrawn; Withdraw only from Willing. Anything else is refused with 409. Each answer is time-stamped in `request_response_log`.

## 5. Privacy (13.9, FR-DON-12)
* Before Willing the hospital knows nothing about a donor except a count.
* After Willing, H-05 shows name, group, area and phone (Member 5's `loadWillingDonors`). After Withdraw they disappear again.
* A donor never sees the hospital's contact person or phone.
* A donor can open a request only if it is relevant to them, they were matched to it, or they already answered it. Anything else is 404.
* The hospital is notified of **Willing** and **Withdrawn** (not Declined).

## 6. Availability (13.10)
The D-01 checkbox calls `PATCH /api/donor/availability`. It takes effect for the very next matching run. A Not-available donor is not matched but still sees the list and can answer.

## 7. Escalation (13.11, FR-NOT-11)
| Urgency | When | What |
| --- | --- | --- |
| Urgent | still open after **2 hours** and fewer Willing donors than units needed | notify the **next 50** |
| Critical | still unmet after **30 minutes** | widen the distance by **10 km** and notify the newly matched |

Each escalation is recorded first (`request_escalations`), so it runs **once** even if two pages load together. A request with no match rows yet is also matched when the sweep runs, so seeded or older requests are not skipped.

## 8. Demo data (13.12)
`pnpm db:seed` adds 8 donors (password `WaslDemo#2026`) next to Ali Raza: Sara Ahmed `+923001110001` (O-, Clifton), Bilal Khan `…002` (O+, Gulshan), Hina Siddiqui `…003` (A+, DHA, never donated), Omar Farooq `…004` (O-, Malir, donated 30 days ago, so **not notified**), Zainab Malik `…005` (O-, **Not available**), Danish Raza `…006` (O-, **urgent notices off**), Farah Noor `…007` (B+), Imran Shah `…008` (AB+). Match rows for the seeded O- Critical and Urgent requests are created the first time a donor or hospital page loads.

## 9. Known limits (honest list)
* **No background scheduler.** Escalation and first matching of old requests run when a donor or hospital page loads (like the expiry sweep). If nobody opens the app, an escalation waits.
* **Designated collection bank (FR-DON-12 / FR-NOT-02):** the data is available (`loadWillingDonors`) and the bank is not notified by this module. A bank screen showing willing donors belongs to Module 12's bank screens (Member 3) and was not changed here.
* **Planned requests** are shown on a donor's list if compatible and within the Urgent distance (the SRS says Planned never **triggers** matching, not that donors cannot see them). Assumption.
* The hospital notification for a response goes to the hospital's platform notices only (Module 14 rule).
* A-07's "responses" figure counts every row of `request_responses`, including Declined and Withdrawn.
* Donation history: when a hospital records **Donation completed**, an entry "Recorded by org" is added to the donor's history (FR-NOT-03); changing the outcome removes it.

## 10. How to check it yourself
1. `pnpm db:reset && pnpm db:seed && pnpm dev`.
2. Hospital `hospital@demo.wasl`: create an **O- red cells Critical** request. H-04 shows a donors-notified number, no names.
3. Donor `+923009876543` (Ali): open **Home**, press the request, press **I'm willing**.
4. Back as the hospital: H-05 now lists Ali with his phone. Ali presses **Withdraw**; Ali disappears.
5. Log in as Omar (`+923001110004`): he sees the request but was not notified. Zainab (Not available) also sees it.
6. Run `node scripts/verify-matching.mjs` (82 checks) and `pnpm test` (542 tests).
