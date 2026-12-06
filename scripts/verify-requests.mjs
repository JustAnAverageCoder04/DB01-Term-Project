#!/usr/bin/env node
/**
 * Wasl - hospital blood requests end-to-end verification (Member 5: Module 10, Sprint 2).
 *
 * Expects the app to be running (pnpm dev) on a freshly seeded database, then:
 *     node scripts/verify-requests.mjs
 *     node scripts/verify-requests.mjs --json tests/member-5/results/requests-api-latest.json
 *
 *   1. access control: anonymous, wrong role, unverified organization, CSRF
 *   2. H-03 create: validation (every field), delivery date rules, success -> REQ-YYYY-NNNN, redirect to H-04
 *   3. H-04 matching banks page, H-05 detail, H-07 list and filters
 *   4. H-06 edit: validation, below-received refusal, history, unchanged dates not re-checked
 *   5. statuses: partial -> fulfilled, cancel (reason needed), closed requests refuse every action
 *   6. isolation: another hospital's request is 404
 *   7. Member 2 integration: A-07 request tab, flag a request, duplicate 409, dismiss, hide -> cancelled + notice
 *   8. the demo data: one request in every status
 *
 * It creates requests in the local database. Reset with:  pnpm db:reset && pnpm db:seed
 */

import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const jsonFlagIndex = args.indexOf("--json");
const jsonPath = jsonFlagIndex >= 0 ? args[jsonFlagIndex + 1] : null;
const positional = args.filter((value, index) => !value.startsWith("--") && index !== jsonFlagIndex + 1);
const BASE_URL = (process.env.BASE_URL || positional[0] || "http://127.0.0.1:3000").replace(/\/$/, "");
const ORIGIN = { origin: BASE_URL };
const DEMO_PASSWORD = "WaslDemo#2026";

const results = [];
const startedAt = new Date();

function check(name, condition, detail = "") {
  const ok = Boolean(condition);
  results.push({ name, ok, detail: detail === "" ? "" : String(detail).slice(0, 400) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail !== "" ? `  :: ${String(detail).slice(0, 240)}` : ""}`);
  return ok;
}

class Session {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }

  storeCookies(response) {
    const raw =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [response.headers.get("set-cookie")].filter(Boolean);
    for (const cookie of raw) {
      const pair = cookie.split(";")[0];
      const equals = pair.indexOf("=");
      if (equals > 0) this.cookies.set(pair.slice(0, equals).trim(), pair.slice(equals + 1));
    }
  }

  headers(extra = {}) {
    const cookie = [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
    return { ...ORIGIN, ...(cookie ? { cookie } : {}), ...extra };
  }

  async request(path, options = {}) {
    const response = await fetch(`${BASE_URL}${path}`, {
      redirect: "manual",
      ...options,
      headers: this.headers(options.headers),
    });
    this.storeCookies(response);
    return response;
  }

  async postJson(path, body) {
    const response = await this.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  }

  async patchJson(path, body) {
    const response = await this.request(path, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  }

  async get(path) {
    const response = await this.request(path);
    const text = await response.text();
    return { status: response.status, location: response.headers.get("location"), text };
  }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${BASE_URL}/`, { signal: AbortSignal.timeout(5000) });
      if (response.status === 200) return true;
    } catch {
      /* not ready yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return false;
}

async function login(label, identifier, password) {
  const session = new Session(label);
  const res = await session.postJson("/api/auth/login", { identifier, password });
  check(`${label} can log in`, res.status === 200, res.status);
  return session;
}

const fields = (r) => (r.data?.errors ?? []).map((e) => `${e.field}:${e.message}`).sort().join(",");
const day = 24 * 60 * 60 * 1000;
function karachiDay(offsetDays) {
  return new Date(Date.now() + offsetDays * day + 5 * 3600 * 1000).toISOString().slice(0, 10);
}
const NEEDED = `${karachiDay(6)}T10:00`;
const goodBody = (over = {}) => ({
  bloodGroup: "A-",
  component: "Platelets",
  units: 3,
  urgency: "Urgent",
  neededBy: NEEDED,
  deliveryDate: karachiDay(4),
  contactPerson: "Dr Ayesha Khan",
  contactPhone: "+923001234567",
  collectionBankId: "",
  ...over,
});

async function main() {
  console.log(`Wasl hospital request verification against ${BASE_URL}`);
  if (!(await waitForServer())) {
    console.error(`\nCould not reach ${BASE_URL}. Start the app first (pnpm dev) and run again.`);
    process.exit(2);
  }

  const hospital = await login("hospital", "hospital@demo.wasl", DEMO_PASSWORD);
  const bank = await login("blood bank", "bank@demo.wasl", DEMO_PASSWORD);
  const donor = await login("donor", "+923009876543", DEMO_PASSWORD);
  const organizer = await login("organizer", "organizer@demo.wasl", DEMO_PASSWORD);
  const pending = await login("pending organization", "pending@demo.wasl", DEMO_PASSWORD);
  const admin = await login("administrator", "admin@wasl.pk", "WaslAdmin#2026");
  const anon = new Session("anon");

  // --- 1. access control ---------------------------------------------------------------
  check("anon: list -> 401", (await anon.request("/api/hospital/requests")).status === 401);
  check("anon: create -> 401", (await anon.postJson("/api/hospital/requests", goodBody())).status === 401);
  for (const [label, s] of [["blood bank", bank], ["donor", donor], ["organizer", organizer]]) {
    check(`${label}: list -> 403`, (await s.request("/api/hospital/requests")).status === 403);
    check(`${label}: create -> 403`, (await s.postJson("/api/hospital/requests", goodBody())).status === 403);
  }
  const pend = await pending.request("/api/hospital/requests");
  check("unverified organization refused", [401, 403].includes(pend.status), pend.status);
  const cross = await hospital.request("/api/hospital/requests", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://evil.example" },
    body: JSON.stringify(goodBody()),
  });
  check("cross-origin create refused (CSRF)", cross.status === 403, cross.status);
  check("anon: /hospital/requests redirects", [302, 303, 307].includes((await anon.get("/hospital/requests")).status));
  check("anon: /hospital/requests/new redirects", [302, 303, 307].includes((await anon.get("/hospital/requests/new")).status));
  check("donor cannot see H-07", !(await donor.get("/hospital/requests")).text.includes("My requests"));

  // --- 2. H-03 ---------------------------------------------------------------------------
  const h03 = await hospital.get("/hospital/requests/new");
  check("H-03 page loads", h03.status === 200, h03.status);
  check(
    "H-03 has every wireframe field",
    ["bloodGroup", "component", "units", "neededBy", "deliveryDate", "contactPerson", "contactPhone", "collectionBankId"].every((n) => h03.text.includes(`name="${n}"`)),
  );
  check("H-03 has Critical, Urgent, Planned", ["Critical", "Urgent", "Planned"].every((t) => h03.text.includes(t)));
  check("H-03 says no patient names are collected", /patient name/i.test(h03.text));
  check("H-03 has Submit and Cancel", h03.text.includes("Submit request") && h03.text.includes("Cancel"));
  check("H-03 is not the placeholder any more", !h03.text.includes("Wireframe H-03"));
  const prefilled = await hospital.get("/hospital/requests/new?bloodGroup=O-&component=Platelets");
  check("H-03 prefills from the H-02 link", prefilled.status === 200 && prefilled.text.includes("Platelets"));

  const empty = await hospital.postJson("/api/hospital/requests", {});
  check("empty form -> 400 with every field", empty.status === 400 && fields(empty).split(",").length >= 8, fields(empty));
  const cases = [
    ["blood group invalid", { bloodGroup: "Q+" }, "bloodGroup:invalid"],
    ["component invalid", { component: "Bone" }, "component:invalid"],
    ["units 0", { units: 0 }, "units:invalid"],
    ["units 101", { units: 101 }, "units:invalid"],
    ["units 2.5", { units: 2.5 }, "units:invalid"],
    ["units text", { units: "abc" }, "units:invalid"],
    ["urgency invalid", { urgency: "Soon" }, "urgency:invalid"],
    ["needed-by in the past", { neededBy: `${karachiDay(-1)}T10:00`, deliveryDate: karachiDay(0) }, "neededBy:past"],
    ["needed-by not a date", { neededBy: "next week" }, "neededBy:invalid"],
    ["delivery date yesterday", { deliveryDate: karachiDay(-1) }, "deliveryDate:past"],
    ["delivery date after needed-by", { deliveryDate: karachiDay(7) }, "deliveryDate:afterNeededBy"],
    ["delivery date not a date", { deliveryDate: "2026-02-30" }, "deliveryDate:invalid"],
    ["delivery date missing", { deliveryDate: "" }, "deliveryDate:required"],
    ["contact person too short", { contactPerson: "A" }, "contactPerson:tooShort"],
    ["contact phone invalid", { contactPhone: "123" }, "contactPhone:invalid"],
    ["collection bank not a uuid", { collectionBankId: "x" }, "collectionBankId:invalid"],
  ];
  for (const [name, over, expected] of cases) {
    const r = await hospital.postJson("/api/hospital/requests", goodBody(over));
    check(`H-03 ${name} -> 400 ${expected}`, r.status === 400 && fields(r).includes(expected), fields(r));
  }

  const sameDay = await hospital.postJson("/api/hospital/requests", goodBody({ deliveryDate: karachiDay(6), planned: true }));
  check("delivery date equal to needed-by is allowed (201)", sameDay.status === 201, JSON.stringify(sameDay.data));

  const created = await hospital.postJson("/api/hospital/requests", goodBody());
  check("H-03 valid submit -> 201", created.status === 201, JSON.stringify(created.data));
  const id = created.data?.id;
  const number = created.data?.requestNumber ?? "";
  check("request number is REQ-YYYY-NNNN", /^REQ-\d{4}-\d{4}$/.test(number), number);
  check("redirects to H-04", created.data?.redirect === `/hospital/requests/${id}/match`, created.data?.redirect);
  const second = await hospital.postJson("/api/hospital/requests", goodBody({ units: 2 }));
  const n1 = Number(number.slice(-4));
  const n2 = Number((second.data?.requestNumber ?? "").slice(-4));
  check("request numbers increase by one", n2 === n1 + 1, `${number} -> ${second.data?.requestNumber}`);

  // --- 3. H-04, H-05, H-07 -----------------------------------------------------------------
  const h04 = await hospital.get(`/hospital/requests/${id}/match`);
  check("H-04 loads and shows the request number", h04.status === 200 && h04.text.includes(number), h04.status);
  check("H-04 shows the delivery date", h04.text.includes(karachiDay(4).slice(0, 4)));
  check("H-04 is not the placeholder", !h04.text.includes("Wireframe H-04"));
  const h05 = await hospital.get(`/hospital/requests/${id}`);
  check("H-05 loads with the request number and urgency", h05.status === 200 && h05.text.includes(number) && h05.text.includes("Urgent"));
  check("H-05 has the status actions", h05.text.includes("Mark partially fulfilled") && h05.text.includes("Mark fulfilled") && h05.text.includes("Cancel request"));
  check("H-05 has the Report button", /Report|Flag/.test(h05.text));
  check("H-05 shows a status history", /history/i.test(h05.text));
  check("H-05 is not the placeholder", !h05.text.includes("Wireframe H-05"));
  const detail = await hospital.request(`/api/hospital/requests/${id}`);
  const detailData = await detail.json();
  check("API detail returns the request", detail.status === 200 && detailData.request?.requestNumber === number);
  check("API detail returns history, offers, donors lists", Array.isArray(detailData.history) && Array.isArray(detailData.offers) && Array.isArray(detailData.willingDonors));
  const h07 = await hospital.get("/hospital/requests");
  check("H-07 lists the new request", h07.status === 200 && h07.text.includes(number));
  check("H-07 has Active and History sections", h07.text.includes("Active") && h07.text.includes("History"));
  check("H-07 is not the placeholder", !h07.text.includes("Wireframe H-07"));
  for (const f of ["open", "partially_fulfilled", "fulfilled", "cancelled", "expired", "all"]) {
    const r = await hospital.request(`/api/hospital/requests?status=${f}`);
    const d = await r.json();
    check(`H-07 filter ${f} -> 200`, r.status === 200 && d.filter === f, r.status);
  }
  const bogus = await (await hospital.request("/api/hospital/requests?status=bogus")).json();
  check("H-07 unknown filter falls back to all", bogus.filter === "all");
  const h01 = await hospital.get("/hospital");
  check("H-01 lists the real request", h01.text.includes(number));

  // --- 4. H-06 edit ------------------------------------------------------------------------
  const h06 = await hospital.get(`/hospital/requests/${id}/edit`);
  check("H-06 loads with units, urgency, needed-by and delivery date", h06.status === 200 && ["units", "neededBy", "deliveryDate"].every((n) => h06.text.includes(`name="${n}"`)) && ["Critical", "Urgent", "Planned"].every((t) => h06.text.includes(t)));
  check("H-06 has Save changes and the cancel block", h06.text.includes("Save changes") && /Cancel request/.test(h06.text));
  const editBody = (over = {}) => ({ units: 3, urgency: "Urgent", neededBy: NEEDED, deliveryDate: karachiDay(4), reason: "", ...over });
  const e0 = await hospital.patchJson(`/api/hospital/requests/${id}`, editBody({ units: 0 }));
  check("H-06 units 0 -> 400", e0.status === 400 && fields(e0).includes("units:invalid"), fields(e0));
  const e1 = await hospital.patchJson(`/api/hospital/requests/${id}`, editBody({ deliveryDate: karachiDay(-1) }));
  check("H-06 delivery date in the past -> 400", e1.status === 400 && fields(e1).includes("deliveryDate:past"), fields(e1));
  const e2 = await hospital.patchJson(`/api/hospital/requests/${id}`, editBody({ deliveryDate: karachiDay(8) }));
  check("H-06 delivery date after needed-by -> 400", e2.status === 400 && fields(e2).includes("deliveryDate:afterNeededBy"), fields(e2));
  const e3 = await hospital.patchJson(`/api/hospital/requests/${id}`, editBody({ units: 5, urgency: "Critical", reason: "More patients" }));
  check("H-06 valid edit -> 200", e3.status === 200, JSON.stringify(e3.data));
  const after = await (await hospital.request(`/api/hospital/requests/${id}`)).json();
  check("H-06 saved the new units and urgency", after.request.units === 5 && after.request.urgency === "Critical");
  check("H-06 added an 'edited' history entry", after.history.some((h) => h.event === "edited"));
  const e4 = await hospital.patchJson(`/api/hospital/requests/${id}`, editBody({ units: 6, urgency: "Critical" }));
  check("H-06 quantity-only edit with unchanged dates -> 200", e4.status === 200, JSON.stringify(e4.data));

  // --- 5. statuses --------------------------------------------------------------------------
  const st = (rid, body) => hospital.postJson(`/api/hospital/requests/${rid}/status`, body);
  check("status: unknown action -> 400", (await st(id, { action: "explode" })).status === 400);
  check("status: partial without units -> 400", (await st(id, { action: "partial" })).status === 400);
  check("status: partial 0 -> 400", (await st(id, { action: "partial", unitsReceived: 0 })).status === 400);
  check("status: partial all units -> 400 (that is Fulfilled)", (await st(id, { action: "partial", unitsReceived: 6 })).status === 400);
  const p1 = await st(id, { action: "partial", unitsReceived: 2 });
  check("status: partial 2 of 6 -> 200 partially_fulfilled", p1.status === 200 && p1.data?.status === "partially_fulfilled", JSON.stringify(p1.data));
  check("status: partial not above what was received -> 400", (await st(id, { action: "partial", unitsReceived: 2 })).status === 400);
  const p2 = await st(id, { action: "partial", unitsReceived: 4 });
  check("status: partial 4 of 6 -> 200", p2.status === 200 && p2.data?.request?.unitsReceived === 4);
  const lowEdit = await hospital.patchJson(`/api/hospital/requests/${id}`, editBody({ units: 4, urgency: "Critical" }));
  check("H-06 units cannot drop to what was received -> 400", lowEdit.status === 400 && fields(lowEdit).includes("units:belowReceived"), fields(lowEdit));
  const f1 = await st(id, { action: "fulfilled" });
  check("status: fulfilled -> 200", f1.status === 200 && f1.data?.status === "fulfilled", JSON.stringify(f1.data));
  const fin = await (await hospital.request(`/api/hospital/requests/${id}`)).json();
  check("fulfilled request has all units received", fin.request.unitsReceived === fin.request.units);
  check("history has the status changes", fin.history.filter((h) => h.event === "status_changed").length >= 3);
  check("closed: edit -> 409", (await hospital.patchJson(`/api/hospital/requests/${id}`, editBody())).status === 409);
  check("closed: partial -> 409", (await st(id, { action: "partial", unitsReceived: 5 })).status === 409);
  check("closed: fulfilled again -> 409", (await st(id, { action: "fulfilled" })).status === 409);
  check("closed: cancel -> 409", (await st(id, { action: "cancel", reason: "too late" })).status === 409);
  check("H-05 of a fulfilled request has no status actions", !(await hospital.get(`/hospital/requests/${id}`)).text.includes("Mark partially fulfilled"));

  const c1 = second.data?.id;
  check("cancel without a reason -> 400", (await st(c1, { action: "cancel" })).status === 400);
  check("cancel with a 2-character reason -> 400", (await st(c1, { action: "cancel", reason: "ab" })).status === 400);
  const c2 = await st(c1, { action: "cancel", reason: "Blood received from another source" });
  check("cancel with a reason -> 200 cancelled", c2.status === 200 && c2.data?.status === "cancelled", JSON.stringify(c2.data));
  const cancelled = await (await hospital.request(`/api/hospital/requests/${c1}`)).json();
  check("cancelled request keeps its reason", cancelled.request.cancelReason === "Blood received from another source");
  check("cancelled request is in the History section of H-07", (await hospital.get("/hospital/requests?status=cancelled")).text.includes(second.data.requestNumber));

  // donor outcome on a request with no donors
  const bad = await hospital.postJson(`/api/hospital/requests/${sameDay.data.id}/outcome`, { donorId: "nope", outcome: "donated" });
  check("outcome: bad donor id -> 400", bad.status === 400);
  const badOutcome = await hospital.postJson(`/api/hospital/requests/${sameDay.data.id}/outcome`, { donorId: "3f2b8f58-6b54-4a0a-9c8e-0f6a1d2b3c4d", outcome: "maybe" });
  check("outcome: bad outcome -> 400", badOutcome.status === 400);

  // --- 6. isolation ---------------------------------------------------------------------------
  check("unknown request id -> 404", (await hospital.request("/api/hospital/requests/3f2b8f58-6b54-4a0a-9c8e-0f6a1d2b3c4d")).status === 404);
  check("malformed request id -> 404", (await hospital.request("/api/hospital/requests/not-a-uuid")).status === 404);
  check("page: unknown request id is not found", (await hospital.get("/hospital/requests/3f2b8f58-6b54-4a0a-9c8e-0f6a1d2b3c4d")).status === 404);
  check("bank cannot read a hospital request", (await bank.request(`/api/hospital/requests/${id}`)).status === 403);

  // --- 7. Member 2 integration ---------------------------------------------------------------------
  const a07 = await admin.get("/admin/reports?tab=requests");
  check("A-07 request tab loads", a07.status === 200, a07.status);
  check("A-07 counts real requests", /Fulfilled|Open|Cancelled/.test(a07.text));
  const toFlag = await hospital.postJson("/api/hospital/requests", goodBody({ bloodGroup: "B-", units: 1, urgency: "Planned" }));
  const flagId = toFlag.data?.id;
  const flag1 = await bank.postJson("/api/flags", { entityType: "request", entityId: flagId, reason: "Looks like a duplicate request" });
  check("flag a request -> 200", flag1.status === 200 && flag1.data?.ok === true, JSON.stringify(flag1.data));
  const flag2 = await bank.postJson("/api/flags", { entityType: "request", entityId: flagId, reason: "Looks like a duplicate request" });
  check("flag the same request again -> 409", flag2.status === 409, flag2.status);
  const flag3 = await bank.postJson("/api/flags", { entityType: "request", entityId: "3f2b8f58-6b54-4a0a-9c8e-0f6a1d2b3c4d", reason: "Does not exist" });
  check("flag an unknown request -> 404", flag3.status === 404, flag3.status);
  check("A-05 queue shows the flagged request", (await admin.get("/admin/flags")).text.includes("Looks like a duplicate request"));
  const dismissed = await admin.postJson("/api/admin/flags/resolve", { flagId: flag1.data?.id, action: "dismiss", reason: "" });
  check("dismiss the flag -> 200", dismissed.status === 200, JSON.stringify(dismissed.data));
  check("dismissed flag leaves the request open", (await (await hospital.request(`/api/hospital/requests/${flagId}`)).json()).request.status === "open");
  const flag4 = await donor.postJson("/api/flags", { entityType: "request", entityId: flagId, reason: "Suspicious contact number" });
  check("a second flag after dismissal -> 200", flag4.status === 200, flag4.status);
  const hideNoReason = await admin.postJson("/api/admin/flags/resolve", { flagId: flag4.data?.id, action: "hide", reason: "" });
  check("hide without a reason -> 400", hideNoReason.status === 400);
  const hidden = await admin.postJson("/api/admin/flags/resolve", { flagId: flag4.data?.id, action: "hide", reason: "Not a genuine request" });
  check("hide the flagged request -> 200", hidden.status === 200, JSON.stringify(hidden.data));
  const hiddenReq = await (await hospital.request(`/api/hospital/requests/${flagId}`)).json();
  check("hiding cancels the request with the admin reason", hiddenReq.request.status === "cancelled" && String(hiddenReq.request.cancelReason).includes("Not a genuine request"), JSON.stringify(hiddenReq.request));
  check("hiding is written to the request history", hiddenReq.history.some((h) => h.toStatus === "cancelled" || h.to_status === "cancelled"));
  const notices = await hospital.get("/notifications");
  check("the hospital is notified that the request was hidden", /Not a genuine request/.test(notices.text), "");
  check("flag on a closed request -> 409 or 404", [404, 409].includes((await donor.postJson("/api/flags", { entityType: "request", entityId: flagId, reason: "Still bad" })).status));

  // --- 8. demo data ------------------------------------------------------------------------------------
  const all = await (await hospital.request("/api/hospital/requests?status=all")).json();
  const statuses = new Set([...(all.active ?? []), ...(all.history ?? [])].map((r) => r.status));
  for (const s of ["open", "partially_fulfilled", "fulfilled", "cancelled", "expired"]) {
    check(`demo data has a ${s} request`, statuses.has(s));
  }
  const demo = [...(all.active ?? []), ...(all.history ?? [])].find((r) => r.requestNumber === "REQ-" + new Date().getUTCFullYear() + "-0001");
  check("demo request REQ-YYYY-0001 exists (the wireframe request)", Boolean(demo), "");
  check("expired demo request is in History", (all.history ?? []).some((r) => r.status === "expired"));

  // Urdu
  const urdu = new Session("urdu hospital");
  await urdu.postJson("/api/auth/login", { identifier: "hospital@demo.wasl", password: DEMO_PASSWORD });
  urdu.cookies.set("wasl_lang", "ur");
  for (const path of ["/hospital/requests", "/hospital/requests/new", `/hospital/requests/${id}`, `/hospital/requests/${id}/match`]) {
    const page = await urdu.get(path);
    check(`Urdu: ${path.replace(id, ":id")} renders Urdu text`, page.status === 200 && /[؀-ۿ]/.test(page.text), page.status);
  }

  // --- summary --------------------------------------------------------------------------------------------
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (jsonPath) {
    await mkdir(dirname(jsonPath), { recursive: true });
    await writeFile(jsonPath, JSON.stringify({ baseUrl: BASE_URL, startedAt, finishedAt: new Date(), total: results.length, failed: failed.length, results }, null, 2));
  }
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
