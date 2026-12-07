# Demo script — five minutes, one rule at a time

Each step says what to click, what to say, and which business rule the viewer is
seeing. **BR numbers refer to the Business Rules section (A–F) of your own
Milestone 1 report** — the full list is in `docs/SQL-GUIDE.md` §6.

Before recording:

```powershell
npm.cmd run db:setup     # fresh demo data
npm.cmd run dev          # http://localhost:3000
```

---

## 1. Overview (20 s) — `/`

> "One PostgreSQL database for donations, screening, component inventory and
> hospital requests. The numbers on this screen come from database views and
> aggregates, not from application code."

## 2. Donors — the 90-day rule (40 s) — `/donor`

Open **Donors**, then **Ali Raza**.

> "Ali donated 20 days ago, so `Eligible today` is No. That is not a JavaScript
> check: the view `v_donor_eligibility` applies BR1 (age 18–65), BR2 (90 days
> between donations) and BR3 (deferral)."

Open **Sana Malik**: age 16, so she can be registered but never selected as a
donor.

## 3. Record a donation — refused, then accepted (90 s) — `/bank/donations/new`

**First, the refusal:**

1. In step **1 · Donor**, open the collapsed row **"Not eligible today (8) — choose one
   to see the database refuse it"** and pick **Ali Raza**.
2. Leave everything else, press **Record donation**.

> "Refused — by the database, not the form. The trigger on `donation` raised
> `BR2: donor 1 last donated on 17 Nov 2026; the next donation is allowed from
> 15 Feb 2027`. This is the whole point of the project: the rule lives with the
> data, so no screen can bypass it."

**Then, a real donation:**

3. In the eligible list at the top of step 1, pick **Zainab Khan**. Keep **Red Cells** and **Plasma** ticked.
4. Press **Record donation**.

> "Accepted. The database generated a 13-character ISBT-128 DIN (BR8) and
> `split_donation()` created the two component units, each with its own expiry
> from the product catalogue (BR7, BR9)."

The page you land on is the **donation detail** — that is where a recorded
donation goes: the collection row plus every unit it produced, each linking to
its own page.

## 4. Where a laboratory result goes (50 s) — `/lab`

Pick any unit in the worklist, choose **HIV** in the *Test* dropdown, choose **Reactive** in the
*Result* dropdown, press **Record**.

The unit disappears from the list immediately - that is the completed action, not a glitch: it
has left "needs testing" because the database quarantined it. A banner at the top says so.

> "The laboratory only records the result. The trigger `trg_test_result` does the
> rest: it quarantines the unit and defers the donor (BR5)."

Click the **unit code** on that row — the unit page shows the result in
**Screening tests**, and **Status history** shows
`Needs_Testing → Quarantined · system · BR5: reactive HIV result`.

That is also where every other result for that unit appears, and why a unit
stays in the worklist until all seven tests are recorded.

## 5. Release a unit (30 s) — a unit page

Open a unit that already has the full panel (e.g. from donation
`0012600000001`), press **Mark ready**.

> "`mark_ready()` refuses unless ABO/Rh, HIV, HBV, HCV, Syphilis, Malaria and the
> antibody screen are all completed and non-reactive, and the unit has not
> expired. Then it starts the 72-hour clock (BR6)."

## 6. Hospital — search and issue (60 s) — `/hospital`

Search **O+ / Red Cells**, then open **Request #3**.

Press **Take sample**, then **Issue unit**.

> "Issuing checks everything at once: the unit must be ready (BR16), not expired
> (BR11), of the requested group and component, the sample under 72 hours old
> (BR17), and the staff member must work at the facility holding the unit (BR20).
> The request then becomes Partially Fulfilled — computed from the `issue` table,
> not stored twice."

The unit disappears from the list; issuing it again is impossible (BR15).

## 7. Administration (20 s) — `/admin`

> "Reports are SQL aggregates — inventory by facility and status, donation
> activity per facility. No reporting framework: `GROUP BY` and `FILTER`."

## 8. Close (20 s)

> "Fourteen tables, seven triggers, ten stored procedures, six views. Twenty-two
> business rules enforced by PostgreSQL; the application renders screens and
> calls the procedures."

---

## If something goes wrong on stage

| Symptom | Cause | Fix |
| --- | --- | --- |
| Connection error | PostgreSQL service stopped | start `postgresql-x64-18`, reload |
| A donor you want is missing | impossible — all donors are listed; ineligible ones are in the second group | pick one from **Eligible today** |
| `duplicate key … donation_pkey` | the sequence was not advanced (fixed in the seed) | `npm.cmd run db:setup` |
| No compatible unit in stock | units were issued/quarantined in an earlier run | `npm.cmd run db:setup` |
| `npm run` refuses to start | PowerShell execution policy | `npm.cmd run …` |

Reset between takes: `npm.cmd run db:setup`. To prove the rules hold before the demo: `npm.cmd run db:verify`.
