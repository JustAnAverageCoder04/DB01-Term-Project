# Wireframes and navigation

Sketches of every screen, in the order a demo walks through them. They match the
implemented pages one-for-one; the box sizes are not to scale.

---

## Navigation

```
                    ┌──────────────────────────────────────────────┐
                    │  BB  Blood Bank MS      Overview Donors Bank │
                    │                         Lab Hospital Admin   │
                    └──────────────────────────────────────────────┘
Overview ──┬── Donors ──┬── Register donor ──► Donor detail
           │            └── Donor detail ──► Donation history
           ├── Blood bank ──┬── Dashboard ──┬── Record donation
           │                │               ├── Inventory ──► Unit detail
           │                │               └── Open requests ──► Request detail
           │                └── Inventory (filters)
           ├── Laboratory ──► Worklist (record test) · Samples
           ├── Hospital ──┬── Central availability ──► New request
           │              └── Requests ──► Request detail ──► Issue unit
           └── Admin ──► Summary · Inventory report · Donation report · Staff · Products
```

Every area is reachable from the header; there is no login, so the five areas
stand for the five roles of the design (BR22).

---

## 1. Overview — `/`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Blood Bank Management System                                          │
│ One database for donations, screening, inventory and requests.        │
├──────────────┬──────────────┬──────────────┬─────────────────────────┤
│ UNITS        │ DONATIONS    │ REQUESTS     │ FACILITIES              │
│ 9            │ 7            │ 4            │ 2                       │
├──────────────────────────────────┬────────────────────────────────────┤
│ Where to go                      │ Stock by facility                  │
│ ▸ Donor                         │ Facility        Ready Test Q Disc  │
│ ▸ Blood bank                    │ Karachi BB        1    3   1   1   │
│ ▸ Laboratory                    │ Clifton BB        3    1   0   0   │
│ ▸ Hospital                      │                                    │
│ ▸ Administration                │                                    │
└──────────────────────────────────┴────────────────────────────────────┘
```

## 2. Donors — `/donor`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Donors                                        [ Register donor ]      │
│ Eligibility is computed by v_donor_eligibility (BR1, BR2, BR3).       │
├───────────────────────────────────────────────────────────────────────┤
│ [ search name / phone / group ............................ ] [Search] │
├───────────────┬───────┬─────┬───────────┬───────────┬────────┬───────┤
│ Donor         │ Group │ Age │ Last don. │ Next elig.│ Status │ Today │
│ Ali Raza      │ O+    │ 31  │ 17 Nov 26 │ 15 Feb 27 │ Elig.  │  No   │
│ Sana Malik    │ O+    │ 16  │ —         │ —         │ Elig.  │  No   │
└───────────────┴───────┴─────┴───────────┴───────────┴────────┴───────┘
```

## 3. Register donor — `/donor/new`

```
┌───────────────────────────────────────────────────────────────┐
│ Register a donor                                              │
│ Age is checked when the donor gives blood, not at signup.     │
├───────────────────────────────────────────────────────────────┤
│ Full name        [..........................................] │
│ Date of birth    [ 1995-03-14 ]   Gender  [ Male        ▾ ]   │
│ Blood group      [ O+          ▾ ]                            │
│ Contact number   [ 0300-1234567    ]                          │
│                                     [Cancel] [Register donor] │
└───────────────────────────────────────────────────────────────┘
```

## 4. Donor detail — `/donor/[id]`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Ali Raza                                                              │
│ O+ · Male · 31 years · 0300-1111111            [ Back to donors ]     │
├──────────────────────────┬────────────────────────────────────────────┤
│ ELIGIBILITY              │ DONATION HISTORY                           │
│ Status      Eligible     │ DIN            Date        Facility  Units  │
│ Today       No           │ 0012600000001  17 Nov 2026 Karachi   2      │
│ Age         31           │ 0012600000007  scheduled   Karachi   0      │
│ Last        17 Nov 2026  │                                            │
│ Next        15 Feb 2027  │                                            │
└──────────────────────────┴────────────────────────────────────────────┘
```

## 5. Blood-bank dashboard — `/bank`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Blood bank                                    [ Record donation ]    │
├────────┬────────┬────────┬────────────┬──────────────────────────────┤
│ TOTAL  │ READY  │ TESTING│ QUARANTINE │ ISSUED/DISCARDED             │
│   9    │   4    │   2    │     1      │        3                     │
├────────────────────────────────────┬──────────────────────────────────┤
│ EXPIRING WITHIN 7 DAYS             │ DONORS TO NOTIFY (BR21)          │
│ Unit          Group Expires Status │ Donor      Group Request         │
│ …0002-01      A+    2 d   Retest   │ Usman…     O-    AKUH (Urgent)   │
├────────────────────────────────────┴──────────────────────────────────┤
│ REQUESTS WAITING FOR STOCK            (#, hospital, needs, remaining) │
└───────────────────────────────────────────────────────────────────────┘
```

## 6. Inventory — `/bank/inventory`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Inventory                                                             │
├───────────────────────────────────────────────────────────────────────┤
│ [Facility ▾] [Group ▾] [Component ▾] [Status ▾]            [Filter]   │
├───────────────┬──────┬───────────┬──────────┬────────┬───────────────┤
│ Unit          │ Grp  │ Component │ Facility │ Expires│ Status        │
│ …0001-02      │ O+   │ Plasma    │ Karachi  │ 17 Nov │ Ready_for_…   │
│ …0004-01      │ O-   │ Red Cells │ Karachi  │ 15 Dec │ Quarantined   │
└───────────────┴──────┴───────────┴──────────┴────────┴───────────────┘
```

## 7. Unit detail — `/bank/units/[id]`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Unit 0012600000004-01                                                 │
│ O- Red Cells · 250 ml · Karachi Blood Bank     [ Back to inventory ]  │
├──────────────────────────┬────────────────────────────────────────────┤
│ UNIT                     │ SCREENING TESTS                            │
│ Status   Quarantined     │ Test            Result   Status   Tech     │
│ DIN      …0004           │ HIV             Reactive Reactive Sana     │
│ Donor    Usman Tariq     │                                            │
│ Expires  15 Dec 2026     ├────────────────────────────────────────────┤
│                          │ ACTIONS                                    │
│                          │ [Quarantine reason…] [Quarantine]          │
│                          │ [Send to ▾]          [Transfer]            │
├──────────────────────────┴────────────────────────────────────────────┤
│ STATUS HISTORY   Needs_Testing → Quarantined · 07 Dec · system · BR5  │
└───────────────────────────────────────────────────────────────────────┘
```

## 8. Record donation — `/bank/donations/new`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Record a donation                                                     │
├───────────────────────────────────────────────────────────────────────┤
│ Donor       [ Ali Raza — O+ — 0300-1111111                    ▾ ]     │
│ Facility    [ Karachi Blood Bank                              ▾ ]     │
│ Recorded by [ Bilal Khan (facility 1)                         ▾ ]     │
│ Type        [ Whole Blood ▾ ]    Volume [ 450 ] ml                    │
│ Container   [ MACO-4R ]          Lot    [ LOT-2026-01 ]               │
├───────────────────────────────────────────────────────────────────────┤
│ SPLIT INTO COMPONENTS                                                 │
│ [x] Red Cells  E0001 · 42 days · 2.0-6.0 °C                           │
│ [ ] Platelets  E0002 · 5 days · 20.0-24.0 °C   …                      │
│                                     [Cancel]  [Record donation]       │
└───────────────────────────────────────────────────────────────────────┘
```

## 9. Laboratory — `/lab`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Laboratory                                                            │
│ A unit is released only when the whole panel is complete (BR4).       │
├───────────────────────────────────────────────────────────────────────┤
│ ┌ 0012600000004-02   O-   Plasma   Needs_Testing ───────────────────┐ │
│ │ Karachi BB · Donor Usman Tariq · expires …                        │ │
│ │ Completed 0/7 — still missing ABO/Rh, HIV, HBV, HCV, …            │ │
│ │ [Test ▾][Result Negative][Technician ▾]              [Record]     │ │
│ └───────────────────────────────────────────────────────────────────┘ │
├───────────────────────────────────────────────────────────────────────┤
│ CROSSMATCH SAMPLES   #  Patient  Request  Age  Status  Valid          │
└───────────────────────────────────────────────────────────────────────┘
```

## 10. Hospital search — `/hospital`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Central blood availability                    [ My requests ]         │
├───────────────────────────────────────────────────────────────────────┤
│ [Any group ▾] [Any component ▾] [Any facility ▾]        [Search]      │
├───────────────┬──────────────┬──────┬───────────┬───────┬────────────┤
│ Facility      │ Address      │ Grp  │ Component │ Units │ Expiry     │
│ Clifton BB    │ Clifton      │ A-   │ Red Cells │   1   │ 03 Jan 27  │
│ Karachi BB    │ Saddar       │ O+   │ Plasma    │   1   │ 17 Nov 27  │
│                                                       [Request]      │
└───────────────┴──────────────┴──────┴───────────┴───────┴────────────┘
```

## 11. New request — `/hospital/requests/new`

```
┌───────────────────────────────────────────────────────────────────────┐
│ New blood request                                                     │
├───────────────────────────────────────────────────────────────────────┤
│ Hospital   [ Aga Khan University Hospital                    ▾ ]      │
│ Patient    [ Kamran Yousuf — MRN-1001 — O+ (hospital 1)      ▾ ]      │
│ Group      [ O+ ▾ ]      Component [ Red Cells (E0001) ▾ ]            │
│ Quantity   [ 2 ]         Urgency   [ Emergency ▾ ]                    │
│ Needed by  [ 2026-12-07T18:00 ]                                       │
│                                     [Cancel]  [Submit request]        │
└───────────────────────────────────────────────────────────────────────┘
```

## 12. Request detail — `/hospital/requests/[id]`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Request #3                                                            │
│ Aga Khan University Hospital · Kamran Yousuf · needs O+ Red Cells     │
├──────────────────────────┬────────────────────────────────────────────┤
│ REQUEST                  │ CROSSMATCH SAMPLES          [Take sample]  │
│ Status  Partially Fulf.  │ Sample  Collected  Status      Valid       │
│ Urgency Emergency        │ 1       07 Dec     Crossmatched yes        │
│ Qty 2 · Issued 1 · Left 1│                                            │
├──────────────────────────┴────────────────────────────────────────────┤
│ COMPATIBLE UNITS IN STOCK                                             │
│ Unit           Facility   Expires      [Sample ▾] [Issue unit]        │
├───────────────────────────────────────────────────────────────────────┤
│ UNITS ISSUED     Unit  Group  Crossmatch  Issued by  When              │
└───────────────────────────────────────────────────────────────────────┘
```

## 13. Administration — `/admin`

```
┌───────────────────────────────────────────────────────────────────────┐
│ Administration                                                        │
├──────────┬──────────┬──────────┬──────────────────────────────────────┤
│FACILITIES│ STAFF    │ DONORS   │ UNITS                                │
│ 2        │ 5        │ 8        │ 9                                    │
├──────────────────────────┬────────────────────────────────────────────┤
│ INVENTORY BY FACILITY    │ DONATION ACTIVITY                          │
│ ready/testing/quarantined│ donations / completed / scheduled / units  │
├──────────────────────────┼────────────────────────────────────────────┤
│ STAFF                    │ PRODUCT CATALOGUE                          │
│ name / role / facility   │ code / component / shelf life / storage    │
└──────────────────────────┴────────────────────────────────────────────┘
```

---

## Screens and the rule they demonstrate

| Screen | Rules visible |
| --- | --- |
| Overview | BR19 (stock by facility) |
| Donors / donor detail | BR1, BR2, BR3 |
| Register donor | input constraints only; age is checked at donation |
| Blood-bank dashboard | BR6, BR11, BR14, BR21 |
| Inventory | BR6, BR11, BR16 |
| Unit detail + actions | BR4, BR5, BR12, BR15, BR18, BR20 |
| Record donation | BR2, BR3, BR7, BR8, BR9, BR10 |
| Laboratory | BR4, BR5, BR17 |
| Hospital search | BR19 |
| New request | BR13, BR14 |
| Request detail | BR15, BR16, BR17, BR18 |
| Administration | BR9, BR10, BR22 (roles) |
