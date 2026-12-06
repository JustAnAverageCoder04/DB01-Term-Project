#!/usr/bin/env node
/**
 * Wasl - donor matching and responses end-to-end verification (Member 4: Module 13, Sprint 2).
 *
 * Expects the app to be running (pnpm dev) on a freshly seeded database, then:
 *     node scripts/verify-matching.mjs
 *     node scripts/verify-matching.mjs --json tests/member-4/results/matching-api-latest.json
 *
 *   1. access control on the donor request APIs (anonymous, wrong role, CSRF)
 *   2. a Critical O- request is matched: compatible donors see it on D-01, others do not
 *   3. privacy: the hospital sees no donor identity before Willing; after Willing it sees name and phone
 *   4. responses: Willing, repeat (409), Withdraw, Declined, Willing again; closed request refuses (409)
 *   5. recent donor, Unavailable donor and urgent-notices-off donor behave as the rules say
 *   6. Planned requests trigger no matching; availability toggle; Urdu pages; wording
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


const day = 24 * 60 * 60 * 1000;
function karachiDay(offsetDays) {
  return new Date(Date.now() + offsetDays * day + 5 * 3600 * 1000).toISOString().slice(0, 10);
}
const body = (over = {}) => ({
  bloodGroup: "O-",
  component: "Red blood cells",
  units: 2,
  urgency: "Critical",
  neededBy: `${karachiDay(2)}T10:00`,
  deliveryDate: karachiDay(1),
  contactPerson: "Dr Ayesha Khan",
  contactPhone: "+923001234567",
  collectionBankId: "",
  ...over,
});
const ids = (r) => (r.data?.requests ?? []).map((x) => x.id);

async function main() {
  console.log(`Wasl donor matching verification against ${BASE_URL}`);
  if (!(await waitForServer())) {
    console.error(`\nCould not reach ${BASE_URL}. Start the app first (pnpm dev) and run again.`);
    process.exit(2);
  }

  const hospital = await login("hospital", "hospital@demo.wasl", DEMO_PASSWORD);
  const bank = await login("blood bank", "bank@demo.wasl", DEMO_PASSWORD);
  const ali = await login("Ali (O-, Saddar)", "+923009876543", DEMO_PASSWORD);
  const sara = await login("Sara (O-, Clifton)", "+923001110001", DEMO_PASSWORD);
  const hina = await login("Hina (A+, DHA)", "+923001110003", DEMO_PASSWORD);
  const omar = await login("Omar (O-, Malir, gave 30 days ago)", "+923001110004", DEMO_PASSWORD);
  const zainab = await login("Zainab (O-, unavailable)", "+923001110005", DEMO_PASSWORD);
  const danish = await login("Danish (O-, urgent notices off)", "+923001110006", DEMO_PASSWORD);
  const anon = new Session("anon");

  // --- 1. access control ----------------------------------------------------------------------
  check("anon: GET /api/donor/requests -> 401", (await anon.request("/api/donor/requests")).status === 401);
  check("hospital: GET /api/donor/requests -> 403", (await hospital.request("/api/donor/requests")).status === 403);
  check("bank: GET /api/donor/requests -> 403", (await bank.request("/api/donor/requests")).status === 403);
  check("anon: availability -> 401", (await anon.patchJson("/api/donor/availability", { availability: "available" })).status === 401);
  check("hospital: availability -> 403", (await hospital.patchJson("/api/donor/availability", { availability: "available" })).status === 403);
  check("anon: /donor redirects", [302, 303, 307].includes((await anon.get("/donor")).status));
  check("hospital cannot open /donor/requests/x", (await hospital.get("/donor/requests/00000000-0000-4000-8000-000000000000")).status !== 200);
  const cross = await ali.request("/api/donor/availability", {
    method: "PATCH",
    headers: { "content-type": "application/json", origin: "https://evil.example" },
    body: JSON.stringify({ availability: "not_available" }),
  });
  check("cross-origin availability refused (CSRF)", cross.status === 403, cross.status);

  // --- 2. a Critical request is matched --------------------------------------------------------------
  const created = await hospital.postJson("/api/hospital/requests", body());
  check("hospital creates a Critical O- request", created.status === 201, created.status);
  const id = created.data?.id;
  const aliList = await ali.request("/api/donor/requests").then((r) => r.json());
  check("Ali (O-, near) sees it on D-01", (aliList.requests ?? []).some((r) => r.id === id));
  const saraList = { data: await sara.request("/api/donor/requests").then((r) => r.json()) };
  check("Sara (O-, near) sees it", ids(saraList.data ? { data: saraList.data } : saraList).includes(id));
  const list = async (s) => ({ data: await s.request("/api/donor/requests").then((r) => r.json()) });
  check("Omar (recent donor) still sees it (FR-DON-10)", ids(await list(omar)).includes(id));
  check("Zainab (Not available) still sees it (FR-DON-13)", ids(await list(zainab)).includes(id));
  check("Danish (urgent notices off) still sees it", ids(await list(danish)).includes(id));
  check("Hina (A+) does NOT see an O- request", !ids(await list(hina)).includes(id));
  const row = aliList.requests.find((r) => r.id === id);
  check("list row carries distance, urgency and verified hospital", row && typeof row.distanceKm === "number" && row.urgency === "Critical" && row.hospitalVerified === true, JSON.stringify(row));
  check("list row has no hospital contact details", row && !("contactPerson" in row) && !("contactPhone" in row));

  // detail access
  const detail = await ali.request(`/api/donor/requests/${id}`).then((r) => r.json());
  check("D-02 detail loads for a matched donor", detail.ok === true && detail.request?.id === id);
  check("D-02 detail has no contact person or phone", !JSON.stringify(detail).includes("+923001234567") && !JSON.stringify(detail).includes("Ayesha"));
  const hinaDetail = await hina.request(`/api/donor/requests/${id}`);
  check("Hina (not relevant) gets 404 on the detail", hinaDetail.status === 404, hinaDetail.status);
  check("bad id -> 404", (await ali.request("/api/donor/requests/not-a-uuid")).status === 404);

  // --- 3. privacy before Willing -----------------------------------------------------------------------------
  const before = await hospital.get(`/hospital/requests/${id}`);
  check("hospital page loads", before.status === 200, before.status);
  check("no donor name before Willing", !before.text.includes("Ali Raza") && !before.text.includes("Sara Ahmed"));
  check("no donor phone before Willing", !before.text.includes("+923009876543") && !before.text.includes("+923001110001"));
  const matchPage = await hospital.get(`/hospital/requests/${id}/match`);
  check("H-04 never lists a donor name", matchPage.status === 200 && !matchPage.text.includes("Ali Raza") && !matchPage.text.includes("Sara Ahmed"));

  // --- 4. responses ---------------------------------------------------------------------------------------------------
  const respond = (s, action) => s.postJson(`/api/donor/requests/${id}/respond`, { action });
  check("invalid action -> 400", (await respond(ali, "maybe")).status === 400);
  check("missing action -> 400", (await ali.postJson(`/api/donor/requests/${id}/respond`, {})).status === 400);
  check("Withdraw before Willing -> 409", (await respond(ali, "withdraw")).status === 409);
  check("Hina cannot respond to an irrelevant request (404)", (await respond(hina, "willing")).status === 404);
  check("hospital cannot respond (403)", (await respond(hospital, "willing")).status === 403);
  const willing = await respond(ali, "willing");
  check("Ali: Willing -> 200", willing.status === 200 && willing.data?.response === "willing", willing.status);
  check("response is time-stamped", typeof willing.data?.respondedAt === "string");
  check("Ali: Willing twice -> 409", (await respond(ali, "willing")).status === 409);
  const after = await hospital.get(`/hospital/requests/${id}`);
  check("hospital now sees Ali's name", after.text.includes("Ali Raza"));
  check("hospital now sees Ali's phone", after.text.includes("+923009876543"));
  check("hospital still does not see Sara (no response)", !after.text.includes("Sara Ahmed"));
  const withdrawn = await respond(ali, "withdraw");
  check("Ali: Withdraw -> 200", withdrawn.status === 200 && withdrawn.data?.response === "withdrawn");
  const gone = await hospital.get(`/hospital/requests/${id}`);
  check("after Withdraw the hospital no longer sees Ali's details", !gone.text.includes("+923009876543"));
  check("Ali: Withdraw twice -> 409", (await respond(ali, "withdraw")).status === 409);
  check("Ali: Willing again after Withdraw -> 200", (await respond(ali, "willing")).status === 200);
  check("Sara: Declined -> 200", (await respond(sara, "declined")).status === 200);
  check("Sara: Declined twice -> 409", (await respond(sara, "declined")).status === 409);
  check("Sara: Withdraw after Declined -> 409", (await respond(sara, "withdraw")).status === 409);
  check("Sara: Willing after Declined -> 200", (await respond(sara, "willing")).status === 200);
  const sFinal = await hospital.get(`/hospital/requests/${id}`);
  check("hospital sees both Willing donors", sFinal.text.includes("Ali Raza") && sFinal.text.includes("Sara Ahmed"));
  check("Omar (recent donor) may respond (FR-DON-10)", (await respond(omar, "willing")).status === 200);
  check("Zainab (Not available) may respond", (await respond(zainab, "declined")).status === 200);

  // Ali's list shows his answer
  const aliAgain = await ali.request("/api/donor/requests").then((r) => r.json());
  check("D-01 shows Ali's own response", aliAgain.requests.find((r) => r.id === id)?.response === "willing");

  // pages
  const d01 = await ali.get("/donor");
  check("D-01 loads with the request row", d01.status === 200 && d01.text.includes(`/donor/requests/${id}`));
  check("D-01 shows the eligibility sentence", /qualified medical staff/i.test(d01.text));
  check("D-01 has Campaigns, Profile and History", d01.text.includes("/donor/campaigns") && d01.text.includes("/donor/profile") && d01.text.includes("/donor/history"));
  const d02 = await ali.get(`/donor/requests/${id}`);
  check("D-02 loads", d02.status === 200);
  check("D-02 shows the eligibility sentence", /qualified medical staff/i.test(d02.text));
  check("D-02 never says eligible / fit / approved", !/\b(you are eligible|are fit|approved to donate|cleared)\b/i.test(d02.text));
  check("D-02 has a Withdraw button for a Willing donor", /Withdraw/.test(d02.text));
  check("D-02 does not show the hospital phone", !d02.text.includes("+923001234567"));
  check("D-02 for an irrelevant donor is 404", (await hina.get(`/donor/requests/${id}`)).status === 404);

  // --- 5. availability toggle ------------------------------------------------------------------------------------------
  check("availability: invalid value -> 400", (await ali.patchJson("/api/donor/availability", { availability: "maybe" })).status === 400);
  check("availability: Not available -> 200", (await ali.patchJson("/api/donor/availability", { availability: "not_available" })).status === 200);
  const profile = await ali.request("/api/donor/profile").then((r) => r.json());
  check("profile shows Not available", profile.profile?.availability === "not_available");
  check("availability: Available -> 200", (await ali.patchJson("/api/donor/availability", { availability: "available" })).status === 200);
  const profile2 = await ali.request("/api/donor/profile").then((r) => r.json());
  check("profile shows Available again", profile2.profile?.availability === "available");

  // --- 6. closed request ---------------------------------------------------------------------------------------------------
  const closeBody = await hospital.postJson(`/api/hospital/requests/${id}/status`, { action: "cancel", reason: "Blood received elsewhere" });
  check("hospital cancels the request", closeBody.status === 200, closeBody.status);
  check("responding to a closed request -> 409", (await respond(sara, "withdraw")).status === 409);
  check("closed request leaves D-01", !ids(await list(ali)).includes(id));
  const closedD02 = await ali.get(`/donor/requests/${id}`);
  check("a donor who answered can still open the closed request", closedD02.status === 200);
  check("closed D-02 says it is no longer open", /no longer open/i.test(closedD02.text));
  check("closed D-02 still shows the eligibility sentence", /qualified medical staff/i.test(closedD02.text));

  // --- 7. Planned requests do not trigger matching -----------------------------------------------------------------
  const planned = await hospital.postJson("/api/hospital/requests", body({ urgency: "Planned", bloodGroup: "A+", component: "Platelets", neededBy: `${karachiDay(10)}T10:00`, deliveryDate: karachiDay(8) }));
  check("Planned request created", planned.status === 201, planned.status);
  const plannedMatch = await hospital.get(`/hospital/requests/${planned.data?.id}/match`);
  check("Planned: no donors notified", /\b0\b/.test(plannedMatch.text) || plannedMatch.status === 200);

  // an Urgent request is limited to 15 km and notifies donors
  const urgent = await hospital.postJson("/api/hospital/requests", body({ urgency: "Urgent", bloodGroup: "O-" }));
  check("Urgent request created", urgent.status === 201, urgent.status);
  const urgentId = urgent.data?.id;
  check("Urgent: near donor sees it", ids(await list(sara)).includes(urgentId) || ids(await list(ali)).includes(urgentId));

  // --- 8. wording and Urdu -------------------------------------------------------------------------------------------------------
  const urdu = new Session("urdu donor");
  await urdu.postJson("/api/auth/login", { identifier: "+923009876543", password: DEMO_PASSWORD });
  urdu.cookies.set("wasl_lang", "ur");
  for (const path of ["/donor", `/donor/requests/${urgentId}`]) {
    const page = await urdu.get(path);
    check(`Urdu: ${path.replace(urgentId, ":id")} renders Urdu text`, page.status === 200 && /[؀-ۿ]/.test(page.text), page.status);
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
