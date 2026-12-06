# Wasl — Blood Donation and Coordination Platform for Karachi

Wasl (Arabic/Urdu for *connection*) is a web application that lets **verified hospitals, verified
blood banks, donation organizations and donors** share information about blood availability and
blood needs in Karachi.

Wasl **only coordinates information**. It does not store, transport or handle blood, it takes no
payment, and it never decides whether a person is medically eligible to donate — eligibility remains
with qualified medical staff at the time of donation (SRS §1.3, BR-3, BR-4, BR-5).

- **Never run a Node project before?** Follow [`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md)
  step by step — it includes a 5-minute demo script and troubleshooting.
- **New teammate?** Read [`docs/MEMBER-1-EXPLAINED.md`](docs/MEMBER-1-EXPLAINED.md) first: it explains
  what is built in plain words and what each member does next. Then read
  [`docs/HANDOFF.md`](docs/HANDOFF.md) for the exact technical recipe.
- **Sprint 1 backlog:** [`docs/SPRINT-BACKLOG.md`](docs/SPRINT-BACKLOG.md) — module breakdown, member
  responsibilities, and the To Do / In Progress / Done lists. Import [`docs/trello-board.json`](docs/trello-board.json)
  into Trello to create the matching board.
- **Daily Scrum minutes (Sprint 1):** [`docs/DAILY-SCRUM-MINUTES.md`](docs/DAILY-SCRUM-MINUTES.md) —
  the five minuted team check-ins, their durations and decisions.
- **Tests:** [`tests/README.md`](tests/README.md) (how to run/add tests) and Member 1's
  [`tests/member-1/TEST-RESULTS.md`](tests/member-1/TEST-RESULTS.md).
- Full requirements: [`docs/`](docs/) — start with [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
  [`docs/TRACEABILITY.md`](docs/TRACEABILITY.md) and [`docs/SPRINT-BACKLOG.md`](docs/SPRINT-BACKLOG.md).

**Project documents (both sprints):** [Sprint 1 backlog](docs/SPRINT-BACKLOG.md) · [Sprint 2 backlog](docs/SPRINT-2-BACKLOG.md) · [Sprint 1 Trello JSON](docs/trello-board.json) · [Sprint 2 Trello JSON](docs/trello-board-sprint-2.json) · [Sprint 1 minutes](docs/DAILY-SCRUM-MINUTES.md) · [Sprint 2 minutes](docs/DAILY-SCRUM-MINUTES-SPRINT-2.md) · [Sprint 2 traceability](docs/TRACEABILITY-SPRINT-2.md) · [SRS v1.2](docs/source/Wasl-SRS-v1.2.pdf) · [Sprint 2 wireframe amendment](docs/source/Wasl-Wireframes-Sprint2-Amendment.pdf) · [User Manual](docs/USER-MANUAL.md) · [SRS changes](docs/SRS-AMENDMENTS.md).
- Source documents: [`docs/source/`](docs/source/) — the Wasl SRS v1.0 (18 October 2026), the project
  proposal, and the wireframe sheets (as originally submitted).

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15.5 (App Router, React 19, Server Components) |
| Language | TypeScript 5.9 (strict) |
| Styling | Tailwind CSS 3.4, design tokens in `tailwind.config.ts` + `src/app/globals.css` |
| Data store | PostgreSQL. **Embedded PostgreSQL (PGlite)** in development, `pg` against a real PostgreSQL server in production — one schema, one SQL dialect |
| Auth | scrypt password hashing, opaque session tokens (SHA-256 at rest), httpOnly cookie |
| i18n | English + Urdu dictionaries in `src/lib/i18n/parts/*` (no runtime i18n package) |
| Messaging | Twilio adapter, with a development "Dev Outbox" when no provider is configured |
| Tests | `node:test` + `node:assert/strict`, no test framework dependency |

## Prerequisites

- **Node.js 22.18+ or 24.x** — the app *and* the `scripts/*.ts` helpers run through Node's built-in
  TypeScript type stripping, so an older Node cannot run `pnpm db:seed` (verified on Node 24.21).
- **pnpm 9+** (`corepack enable` is the easiest way to get it). The repository pins
  `nodeLinker: hoisted` in `pnpm-workspace.yaml` so `node_modules` is a flat tree; keep that file —
  symlinked layouts break `next build` in environments that do not follow symlinks.
- No PostgreSQL server is needed for local development. The embedded PostgreSQL database is created
  on first run in `.data/wasl-pg` (git-ignored).

## Setup

```bash
pnpm install

# Configuration - only needed once. The defaults work for local development,
# so you can skip this step entirely if you do not want a custom admin account.
cp .env.example .env.local        # macOS / Linux
# Copy-Item .env.example .env.local   # Windows PowerShell

pnpm db:seed   # creates the schema and the demo accounts (safe to run twice)
pnpm dev       # http://localhost:3000
```

The organization registration form asks for an **official mobile number** (not a landline): the
same number is the account's OTP verification and password-recovery contact.

`pnpm db:seed` applies the migrations and seeds one account per role. Other useful commands:

| Command | What it does |
| --- | --- |
| `pnpm db:migrate` | Applies pending migrations only |
| `pnpm db:seed` | Migrates, then creates/updates the demo accounts |
| `pnpm db:reset` | Deletes the local PGlite data directory (refuses if `DATABASE_URL` is set) |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Runs the unit-test suite |

To run against a real PostgreSQL server instead, set `DATABASE_URL` in `.env.local` — nothing else
changes (see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#4-database)).

## Demo accounts

Created by `pnpm db:seed` (`scripts/seed.ts`). Passwords can be overridden with `ADMIN_PASSWORD`
and `DEMO_PASSWORD` in the environment.

| Role | Login | Password | Notes |
| --- | --- | --- | --- |
| Administrator | `admin@wasl.pk` | `WaslAdmin#2026` | From `.env.example`; created only by seeding |
| Verified hospital | `hospital@demo.wasl` | `WaslDemo#2026` | Aga Khan University Hospital |
| Verified blood bank | `bank@demo.wasl` | `WaslDemo#2026` | Karachi Blood Bank |
| Verified blood bank 2 | `bank2@demo.wasl` | `WaslDemo#2026` | Clifton Community Blood Bank (test bank for transfers) |
| Verified organizer | `organizer@demo.wasl` | `WaslDemo#2026` | Wasl Founding Initiative (donation organization) |
| Pending hospital | `pending@demo.wasl` | `WaslDemo#2026` | Stays on the account-status screen (G-04) |
| Rejected organization | `rejected@demo.wasl` | `WaslDemo#2026` | Status screen with the rejection reason |
| Donor | `+923009876543` | `WaslDemo#2026` | Log in with the phone number |

The demo organizations each come with a placeholder licence document so the administrator
verification queue (A-02) has something to open.

### One-time passcodes without an SMS provider

No messaging provider is configured by default, so `sendSms()` writes the message to the
`dev_outbox` table instead of sending it. To finish a donor signup or a password reset locally:

1. Open `/dev/outbox` after pressing **Send code** (development only — the page refuses to render
   when `NODE_ENV=production`), **or** read the code shown in the form's development notice,
   **or** use the `devCode` field in the `/api/auth/otp/send` response.

## Screens

Captured from the running app (rows 1–24 Sprint 1, rows 25–38 Sprint 2) with a headless browser (Playwright) at 1280 px and 390 px
widths, as the seeded demo accounts. They are the verification evidence that the delivered
screens follow the wireframes. The full set is in `docs/screenshots/`.

| # | Screen | Screenshot |
| --- | --- | --- |
| 1 | **G-01** Landing / login | ![G-01](docs/screenshots/01-G-01-landing.png) |
| 2 | **G-01** Landing / login (mobile) | ![G-01 mobile](docs/screenshots/24-G-01-landing-mobile.png) |
| 3 | **G-02** Organization registration | ![G-02](docs/screenshots/02-G-02-organization-registration.png) |
| 4 | **G-03** Donor signup + OTP (mobile) | ![G-03](docs/screenshots/03-G-03-donor-signup-otp.png) |
| 5 | **G-04** Account status — Pending (mobile) | ![G-04](docs/screenshots/04-G-04-account-status-pending.png) |
| 6 | **G-05** Notification centre | ![G-05](docs/screenshots/05-G-05-notification-centre.png) |
| 7 | **G-06** Urdu RTL — donor profile (mobile) | ![G-06](docs/screenshots/06-G-06-urdu-rtl-donor-profile.png) |
| 8 | Forgot password | ![forgot password](docs/screenshots/forgot-password.png) |
| 9 | **A-02** Administrator verification queue | ![A-02](docs/screenshots/07-A-02-admin-verification-queue.png) |
| 10 | **A-03** Administrator account management | ![A-03](docs/screenshots/08-A-03-admin-accounts.png) |
| 11 | **A-04** Campaign review | ![A-04](docs/screenshots/09-A-04-campaign-review.png) |
| 12 | **B-01** Blood-bank dashboard with alerts | ![B-01](docs/screenshots/10-B-01-blood-bank-dashboard.png) |
| 13 | **B-02** Inventory list | ![B-02](docs/screenshots/11-B-02-inventory-list.png) |
| 14 | **B-03** Add batch | ![B-03](docs/screenshots/12-B-03-add-batch.png) |
| 15 | **B-04** Batch detail | ![B-04](docs/screenshots/13-B-04-batch-detail.png) |
| 16 | **B-05** Monitoring settings | ![B-05](docs/screenshots/14-B-05-bank-settings.png) |
| 17 | **H-01** Hospital dashboard | ![H-01](docs/screenshots/15-H-01-hospital-dashboard.png) |
| 18 | **H-02** Blood availability search (with results) | ![H-02](docs/screenshots/16-H-02-hospital-search.png) |
| 19 | **D-03** Donor profile | ![D-03](docs/screenshots/17-D-03-donor-profile.png) |
| 20 | **D-04** Donation history | ![D-04](docs/screenshots/18-D-04-donor-history.png) |
| 21 | **D-05** Browse campaigns | ![D-05](docs/screenshots/19-D-05-campaigns-browse.png) |
| 22 | **D-06** Campaign detail | ![D-06](docs/screenshots/20-D-06-campaign-detail.png) |
| 23 | **O-01** Create campaign | ![O-01](docs/screenshots/21-O-01-create-campaign.png) |
| 24 | **O-02** My campaigns | ![O-02](docs/screenshots/22-O-02-my-campaigns.png) |
| 25 | **H-03** Create request | ![H-03](docs/screenshots/25-H-03-create-request.png) |
| 26 | **H-04** Confirmation and matching banks | ![H-04](docs/screenshots/26-H-04-request-confirmation.png) |
| 27 | **H-05** Request detail | ![H-05](docs/screenshots/27-H-05-request-detail.png) |
| 28 | **H-06** Edit request | ![H-06](docs/screenshots/28-H-06-edit-request.png) |
| 29 | **H-07** My requests | ![H-07](docs/screenshots/29-H-07-my-requests.png) |
| 30 | **D-01** Donor home (matching requests) | ![D-01](docs/screenshots/d01-donor-home.png) |
| 31 | **D-02** Request detail and respond | ![D-02](docs/screenshots/d02-request-respond.png) |
| 38 | **B-07** Record donation | ![B-07](docs/screenshots/36-B-07-record-donation.png) |
| 32 | **B-06** Bank open requests + offer | ![B-06](docs/screenshots/30-B-06-bank-open-requests.png) |
| 33 | **A-01** Administrator dashboard | ![A-01](docs/screenshots/31-A-01-admin-dashboard.png) |
| 34 | **A-05** Flags + hide content | ![A-05](docs/screenshots/32-A-05-admin-flags.png) |
| 35 | **A-06** Audit log | ![A-06](docs/screenshots/33-A-06-audit-log.png) |
| 36 | **A-07** Reports | ![A-07](docs/screenshots/34-A-07-admin-reports.png) |
| 37 | **A-08** Settings + areas | ![A-08](docs/screenshots/35-A-08-admin-settings.png) |

Every implemented route area was loaded in a real browser as each seeded account; cross-role
access is refused (a hospital opening `/bank/inventory` is redirected home, a donor opening
`/hospital` is redirected to `/donor`), a Pending organisation is held on `/status`, and the Urdu
switch sets `<html lang="ur" dir="rtl">` on the whole app. All Sprint 1 and Sprint 2 screens are implemented; no operational placeholder remains.

## Tests

Tests are grouped **by team member**: Member 1's are in `tests/member-1/`, and Members 2–5 add theirs
under `tests/member-N/`. `pnpm test` discovers every `*.test.ts` file automatically. Full instructions,
conventions and per-member templates: [`tests/README.md`](tests/README.md).

```bash
pnpm test          # unit suite, no server needed (559 tests across all members)
pnpm verify:api    # 29-check end-to-end API lifecycle; run `pnpm dev` in another window first
pnpm typecheck     # strict TypeScript check
pnpm build         # production build
```

**Evidence per member:** Member 1 — [TEST-RESULTS](tests/member-1/TEST-RESULTS.md), [SPRINT-2-RESULTS](tests/member-1/SPRINT-2-RESULTS.md), [MANUAL-TEST-CASES](tests/member-1/MANUAL-TEST-CASES.md), `tests/member-1/results/`; Member 2 — [TEST-RESULTS](tests/member-2/TEST-RESULTS.md), [SPRINT-2-RESULTS](tests/member-2/SPRINT-2-RESULTS.md), [MANUAL-TEST-CASES](tests/member-2/MANUAL-TEST-CASES.md); Member 3 — [TEST-RESULTS](tests/member-3/TEST-RESULTS.md), [SPRINT-2-RESULTS](tests/member-3/SPRINT-2-RESULTS.md), [SPRINT-2-MANUAL-CASES](tests/member-3/MANUAL-TEST-CASES-SPRINT2.md), [B-07-CASES](tests/member-3/MANUAL-TEST-CASES-B07.md); Member 4 — [TEST-RESULTS](tests/member-4/TEST-RESULTS.md), [SPRINT-2-RESULTS](tests/member-4/SPRINT-2-TEST-RESULTS.md), [MANUAL-TEST-CASES](tests/member-4/MANUAL-TEST-CASES.md); Member 5 — [TEST-RESULTS](tests/member-5/TEST-RESULTS.md), [SPRINT-2-RESULTS](tests/member-5/SPRINT-2-RESULTS.md), [SPRINT-2-MANUAL-CASES](tests/member-5/SPRINT-2-MANUAL-TEST-CASES.md).

**Suite total: 559/559 passing** — Member 1: 157, Member 2: 70 (Sprint 1 + five Sprint 2 files), Members 3–5: 307 (Member 3 has 11 Module 12 offer tests and 6 B-07 donation tests, Member 5 has 66 Module 10 tests, Member 4 has 68 Module 13 tests), plus Module 14's 25. Member 1 also has 29/29 API lifecycle checks, Member 3 38/38 inventory checks, Member 4 109/109 campaign checks and 82/82 donor matching checks and Member 5 34/34 search checks and 131/131 hospital request checks (all `scripts/verify-*.mjs`).

| File (under `tests/member-1/unit/`) | Covers |
| --- | --- |
| `validation.test.ts` | `src/lib/validation.ts` — mobile/email/password/OTP rules, **FR-VER-01** registration fields, **FR-DON-01** + **DR-03** donor signup |
| `password.test.ts` | `src/lib/auth/password.ts` — scrypt hashing, verification, malformed hashes (**NFR-SEC-01**) |
| `rules.test.ts` | `src/lib/auth/rules.ts` — landing paths, **FR-VER-03**, **NFR-SEC-02** lockout |
| `i18n.test.ts` | `src/lib/i18n/*` — EN/UR key parity and RTL (**NFR-LOC-01**, **NFR-LOC-03**) |
| `format.test.ts` | `src/lib/format.ts` — PKT dates, relative time, file sizes (**NFR-LOC-05**) |
| `csrf.test.ts` | `src/lib/csrf.ts` — same-origin check (**NFR-SEC-04**) |
| `tests/member-2/admin.test.ts` | `src/lib/admin/rules.ts` — account search and status changes, campaign decisions, type guards (**FR-ADM-02**, **FR-ADM-03/04**, **FR-CAM-02**) |
| `tests/member-2/inventory.test.ts` | `src/lib/admin/inventory.ts` — consolidated aggregation, expiring windows, low stock, bank summaries (**FR-ADM-06**) |
| `tests/member-2/settings.test.ts` | `src/lib/admin/settings.ts` — ranges, weights, areas, compatibility matrix (**FR-ADM-10**) |
| `tests/member-2/flags.test.ts` | `src/lib/admin/flags.ts` — flag validation and hide/dismiss rules (**FR-ADM-03/04**) |
| `tests/member-2/audit.test.ts` | `src/lib/admin/audit.ts` — filters, paging and action labels (**FR-ADM-05**) |
| `tests/member-2/reports.test.ts` | `src/lib/admin/reports.ts` — PKT date range and report tabs (**FR-ADM-07/08**) |
| `tests/member-3/unit/inventory-rules.test.ts` | `src/lib/inventory/rules.ts` — batch validation, availability, movements, reservations, transfers (**FR-INV-01…FR-INV-06**) |
| `tests/member-3/unit/monitoring-rules.test.ts` | `src/lib/inventory/monitoring.ts` — expiry windows, low-stock threshold, 24-hour alert rule, sweep timing (**FR-MON-01…FR-MON-06**) |
| `tests/member-4/unit/donor-rules.test.ts` | `src/lib/donor/rules.ts` — donor profile, history, reminders, campaign notices (**FR-DON-02…FR-DON-06**) |
| `tests/member-4/unit/campaign-rules.test.ts` | `src/lib/campaigns/rules.ts` — campaign status rules, approval visibility, filters, outcomes (**FR-CAM-01…FR-CAM-09**) |
| `tests/member-5/unit/search-rules.test.ts` | `src/lib/search/rules.ts` — search validation, grouping, exclusions (**FR-INV-07**, **FR-INV-08**) |
| `tests/member-4/unit/matching-rules.test.ts` | `src/lib/matching/rules.ts` — compatibility, 30/15 km distance, ranking, 90-day interval, waves, escalation timing, responses, privacy (**FR-DON-07…FR-DON-13**, **FR-NOT-01**, **FR-NOT-11**) |

`tests/ts-loader.mjs` is a test-only resolver shim: the i18n module imports its dictionary parts
without file extensions (correct for Next.js/TypeScript, but plain Node needs the extension).
`tests/run-all.ts` imports every discovered test file in one process because some sandboxed
environments block the child-process spawn that `node --test` uses; the tests themselves are plain
`node:test`, so `node --test` works too on a normal machine.

## Project structure

```text
wasl/
├─ src/
│  ├─ app/                     Next.js App Router
│  │  ├─ page.tsx              G-01 landing + login
│  │  ├─ register/organization G-02 organization registration
│  │  ├─ register/donor        G-03 donor signup + OTP
│  │  ├─ status                G-04 pending / rejected / suspended / verified
│  │  ├─ notifications         G-05 notification centre
│  │  ├─ forgot-password       password reset (code + new password)
│  │  ├─ admin/                administrator area (A-01..A-08)
│  │  ├─ hospital/ bank/ donor/ organizer/   role areas
│  │  ├─ dev/outbox            development SMS viewer (not in production)
│  │  └─ api/                  route handlers (auth, documents, language, notifications)
│  ├─ components/
│  │  ├─ ui/                   buttons, fields, badges, cards (design system)
│  │  ├─ forms/                client forms (login, signup, registration, admin verify)
│  │  └─ shell/                header bar, navigation, language switch, notification bell
│  └─ lib/
│     ├─ validation.ts         pure validation rules
│     ├─ format.ts             PKT date/time formatting
│     ├─ csrf.ts               same-origin guard
│     ├─ audit.ts              audit log
│     ├─ messaging.ts          SMS adapter + dev outbox
│     ├─ notifications.ts      notification centre storage
│     ├─ auth/                 password, tokens, sessions, login, OTP, rules, guards
│     ├─ db/                   driver abstraction + migrations
│     └─ i18n/                 dictionaries per module + server locale resolution
├─ scripts/                    connect, migrate, seed, reset (plain Node)
├─ tests/                      tests by member (member-1/ … member-5/) + runner
├─ docs/                       architecture, traceability, sprint backlog, trello board, daily scrum minutes, handoff
└─ .data/                      local PGlite data (git-ignored)
```

## Implemented vs. stubbed

**Implemented (Member 1 — Modules 1 and 9):** login with lockout and deactivation handling,
sessions with a 30-minute idle timeout, organization registration with a mandatory supporting
document, the verification lifecycle (Pending → Verified / Rejected / Suspended / reinstated and
re-apply), the administrator verification queue (A-02 baseline), donor signup with a one-time
passcode and recorded DR-03 consent, the account-status screen with full decision history, forgot
password / reset password, the notification centre shell with unread count, English/Urdu with RTL,
the global header (language switch, notification bell, profile menu), role-based access and route
guards, and the audit log.

**Implemented (Member 2 — Modules 2, 8, 15 and 16):** the verification queue (A-02) with text search,
organisation-type filter, waiting time and the supporting document; administrator account
management (A-03) with search over users and organisations, deactivate/reactivate, protection
against deactivating yourself or the last active administrator, and audited changes; campaign
review (A-04) with approve / reject-with-reason / return-for-changes and an organiser
notification; the consolidated **inventory dashboard** (A-01) with expiring/low-stock indicators and
a read-only bank drill-down; the **flags queue** (A-05) with hide/cancel/dismiss; the **audit
viewer** (A-06); **reports** (A-07) for requests, donation activity and inventory; **platform
settings** (A-08) for matching, monitoring, compatibility and Karachi areas; and the
**waiting-for-you** oversight block. The request report and request flags became active when
Module 10's request table landed. Docs: [`docs/member-2/`](docs/member-2/README.md) ·
tests: [`tests/member-2/`](tests/member-2/MANUAL-TEST-CASES.md) · results:
[`TEST-RESULTS.md`](tests/member-2/TEST-RESULTS.md),
[`SPRINT-2-RESULTS.md`](tests/member-2/SPRINT-2-RESULTS.md).

**Member 3 — Modules 4 and 7 (blood-bank inventory and monitoring) are implemented:** B-01
dashboard with expiry and low-stock alerts, B-02 inventory list with the batch reference, B-03
add batch, B-04 batch detail with movement history, B-05 monitoring settings (per-component
expiry windows and low-stock thresholds), plus reservations, transfers out, issuing units,
corrections, archiving and the 24-hour alert rule. Docs: [`docs/member-3/`](docs/member-3/IMPLEMENTATION-NOTES.md) ·
tests: [`tests/member-3/`](tests/member-3/MANUAL-TEST-CASES.md) · live check: `node scripts/verify-inventory.mjs`.

**Member 5 — Module 5 (hospital blood availability search) is implemented:** H-02 `/hospital/search`
with required blood group and component, results per verified blood bank (quantity, earliest expiry,
area, phone, e-mail, last updated), exclusion of expired / unapproved / reserved stock and unverified
banks, the "as reported by the blood bank" statement, and a no-results state with a create-request
option. Hospital-only (A-12). Docs: [`docs/member-5/`](docs/member-5/IMPLEMENTATION-NOTES.md) ·
tests: [`tests/member-5/`](tests/member-5/MANUAL-TEST-CASES.md) · live check: `node scripts/verify-search.mjs`.

**Member 5 — Module 10 (hospital blood requests, Sprint 2) is implemented:** H-03 `/hospital/requests/new`
(blood group, component, units, urgency buttons, needed-by, **delivery date**, contact person and phone, collection
bank, "no patient names" note), H-04 confirmation with the request number and matching banks, H-05 detail
(information, bank offers, willing donors with outcome buttons, mark partially fulfilled / fulfilled / cancel,
status history, Report), H-06 edit and cancel-with-reason, H-07 My requests (Active and History, status
filters), automatic expiry at the needed-by time, request numbers `REQ-YYYY-NNNN`, and demo requests in every
status. It also activates Member 2's request report (A-07) and request flag/hide (A-05). Docs:
[`docs/member-5/MODULE-10-HOSPITAL-REQUESTS.md`](docs/member-5/MODULE-10-HOSPITAL-REQUESTS.md) ·
tests: [`tests/member-5/`](tests/member-5/SPRINT-2-MANUAL-TEST-CASES.md) · live check: `node scripts/verify-requests.mjs`.

**Member 4 — Modules 3 and 6 (donor profile, history, reminders and donation campaigns) are implemented:**
D-03 `/donor/profile` (blood group, Karachi area, availability, SMS / WhatsApp / Platform channels,
urgent / campaign notices, language, Save, Delete account), D-04 `/donor/history` (total, Self reported /
Recorded by org rows, "+ Add past donation", "Remind me after N days"), D-05 `/donor/campaigns` (Area / Date /
Group filters, search, verified campaign cards), D-06 `/donor/campaigns/[id]` ("I plan to attend"),
O-01 `/organizer/campaigns/new` (Save draft / Submit for approval), O-02 `/organizer/campaigns` (status rows,
Cancel campaign), O-03 `/organizer/campaigns/[id]/complete` (attendees, donations, donor phone), plus an
organizer detail/edit page. Edits to an approved campaign go back to the administrator while donors keep seeing
the approved version. Docs: [`docs/member-4/`](docs/member-4/IMPLEMENTATION-NOTES.md) ·
tests: [`tests/member-4/`](tests/member-4/MANUAL-TEST-CASES.md) · live check: `node scripts/verify-campaigns.mjs`.

**Member 4 — Module 13 (donor matching and request responses) is implemented:**
D-01 `/donor` (the "Available" checkbox that works at once, the matching requests with group, urgency, hospital,
distance and the hospital's Verified mark, Campaigns button, Profile / History links) and D-02
`/donor/requests/[id]` ("I'm willing", "Decline", "Withdraw", the eligibility sentence). Critical and Urgent
requests are matched when they are created or their urgency changes: compatible, Available donors within 30 km
(Critical) or 15 km (Urgent), ranked 60% proximity + 40% time since last donation. The hospital sees only a count
of donors notified; a donor's name and phone reach the hospital only after Willing. Escalation: Urgent notifies the
next 50 after 2 hours, Critical widens the distance by 10 km after 30 minutes (run when pages load; there is no
background scheduler). Docs: [`docs/member-4/MODULE-13-DONOR-MATCHING.md`](docs/member-4/MODULE-13-DONOR-MATCHING.md) ·
tests: [`tests/member-4/`](tests/member-4/SPRINT-2-TEST-RESULTS.md) · live check: `node scripts/verify-matching.mjs`.

**User Manual (all roles):** [`docs/USER-MANUAL.md`](docs/USER-MANUAL.md).

**All wireframe screens are delivered.** H-01…H-07, B-06 and B-07, A-01 and A-05…A-08 are live;
H-05's bank-offer and donor-response lists come from Modules 12 and 13. The only cross-cutting
capability that remains partial is G-07: WhatsApp messages are sent only where a provider is
configured (IR-06), while SMS uses the replaceable adapter or the development outbox.
See [`docs/WIREFRAMES.md`](docs/WIREFRAMES.md) for every screen and
[`docs/TRACEABILITY.md`](docs/TRACEABILITY.md) for the requirement status. Sprint work breakdown
and ownership: [`docs/SPRINT-BACKLOG.md`](docs/SPRINT-BACKLOG.md).
