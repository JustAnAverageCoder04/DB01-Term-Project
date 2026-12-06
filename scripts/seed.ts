/**
 * `pnpm db:seed` - makes the app demoable.
 *
 * Creates:
 *  - the one administrator account (Module 1.6: no public administrator signup)
 *  - one verified hospital, one verified blood bank, one verified donation
 *    organization (so every role can log in and see its own area)
 *  - a SECOND verified blood bank ("Clifton Community Blood Bank", bank2@demo.wasl)
 *    purely as demo/test data for Module 4.7 transfers: a transfer needs a
 *    receiving verified bank, and the demo previously had only one. It is a
 *    test bank, not a real Karachi blood bank; later sprints can reuse it for
 *    request offers and for multi-bank hospital search results.
 *  - one Pending hospital and one Rejected organization with reasons, so the
 *    administrator verification queue (A-02) and the status screen (G-04) are
 *    not empty
 *  - one donor account with a profile
 *  - a few audit/notification rows
 *
 * Running it twice is safe.
 */
import { connect, migrate } from "./connect.ts";
import { hashPassword } from "../src/lib/auth/password.ts";

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "WaslDemo#2026";

// A 1x1 transparent PNG, used as a placeholder supporting document.
const PLACEHOLDER_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

interface SeedOrganization {
  type: "hospital" | "blood_bank" | "donation_org";
  name: string;
  area: string;
  address: string;
  phone: string;
  email: string;
  licence: string;
  representative: string;
  designation: string;
  status: "pending" | "verified" | "rejected" | "suspended";
  reason?: string | null;
  userPassword?: string;
}

const ORGANIZATIONS: SeedOrganization[] = [
  {
    type: "hospital",
    name: "Aga Khan University Hospital",
    area: "Gulshan-e-Iqbal",
    address: "Stadium Road, Karachi",
    phone: "+923001111001",
    email: "hospital@demo.wasl",
    licence: "HOSP-KHI-1001",
    representative: "Dr. Sana Ahmed",
    designation: "Medical Superintendent",
    status: "verified",
  },
  {
    type: "blood_bank",
    name: "Karachi Blood Bank",
    area: "Saddar",
    address: "M.A. Jinnah Road, Saddar, Karachi",
    phone: "+923001111002",
    email: "bank@demo.wasl",
    licence: "BB-KHI-2002",
    representative: "Mr. Bilal Khan",
    designation: "Blood Bank Manager",
    status: "verified",
  },
  {
    // DEMO / TEST DATA - Member 3, Module 4.7.
    // A transfer is recorded by the sending bank and again by the receiving bank,
    // so the demo needs a second VERIFIED blood bank to transfer to. This is not a
    // real Karachi blood bank; keep it for demos and later sprints (request offers,
    // multi-bank search results).
    type: "blood_bank",
    name: "Clifton Community Blood Bank",
    area: "Clifton",
    address: "Khayaban-e-Roomi, Clifton, Karachi",
    phone: "+923001111006",
    email: "bank2@demo.wasl",
    licence: "BB-KHI-2006",
    representative: "Ms. Ayesha Siddiqui",
    designation: "Blood Bank Manager",
    status: "verified",
  },
  {
    type: "donation_org",
    name: "Wasl Founding Initiative",
    area: "Clifton",
    address: "Khayaban-e-Saadi, Clifton, Karachi",
    phone: "+923001111003",
    email: "organizer@demo.wasl",
    licence: "ORG-KHI-3003",
    representative: "Ms. Hina Raza",
    designation: "Programme Lead",
    status: "verified",
  },
  {
    type: "hospital",
    name: "Jinnah Postgraduate Medical Centre",
    area: "Saddar",
    address: "Rafiqui Shaheed Road, Karachi",
    phone: "+923001111004",
    email: "pending@demo.wasl",
    licence: "HOSP-KHI-1004",
    representative: "Dr. Imran Ali",
    designation: "Deputy Director",
    status: "pending",
  },
  {
    type: "blood_bank",
    name: "Karachi Metropolitan Blood Centre",
    area: "North Nazimabad",
    address: "Block H, North Nazimabad, Karachi",
    phone: "+923001111005",
    email: "rejected@demo.wasl",
    licence: "BB-KHI-2005",
    representative: "Mr. Adeel Sheikh",
    designation: "Administrator",
    status: "rejected",
    reason: "The uploaded licence document had expired. Please reapply with a valid licence.",
  },
];

async function ensureAdmin(
  db: Awaited<ReturnType<typeof connect>>,
): Promise<void> {
  const email = (process.env.ADMIN_EMAIL || "admin@wasl.pk").toLowerCase();
  const existing = await db.query<{ id: string }>("SELECT id FROM users WHERE lower(email) = $1", [email]);
  if (existing.rows.length > 0) {
    console.log(`  = admin already exists (${email})`);
    return;
  }

  const password = process.env.ADMIN_PASSWORD || "WaslAdmin#2026";
  const name = process.env.ADMIN_NAME || "Wasl Administrator";
  const phone = process.env.ADMIN_PHONE || "+923000000000";
  const hash = await hashPassword(password);

  await db.query(
    `INSERT INTO users (role, email, phone, password_hash, full_name, status)
     VALUES ('admin', $1, $2, $3, $4, 'active')`,
    [email, phone, hash, name],
  );
  console.log(`  + admin ${email}`);
}

async function ensureOrganization(
  db: Awaited<ReturnType<typeof connect>>,
  org: SeedOrganization,
  passwordHash: string,
): Promise<void> {
  const existing = await db.query<{ id: string }>(
    "SELECT id FROM organizations WHERE lower(official_email) = $1",
    [org.email.toLowerCase()],
  );

  let organizationId: string;
  if (existing.rows.length > 0) {
    organizationId = existing.rows[0].id;
    console.log(`  = organization already exists (${org.name})`);
  } else {
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO organizations
         (type, name, address_karachi, area, official_phone, official_email, licence_number,
          representative_name, representative_designation, verification_status, status_reason, verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING id`,
      [
        org.type,
        org.name,
        org.address,
        org.area,
        org.phone,
        org.email.toLowerCase(),
        org.licence,
        org.representative,
        org.designation,
        org.status,
        org.reason ?? null,
        org.status === "verified" ? new Date().toISOString() : null,
      ],
    );
    organizationId = inserted.rows[0].id;

    await db.query(
      `INSERT INTO organization_documents (organization_id, file_name, mime_type, size_bytes, content)
       VALUES ($1, $2, 'image/png', $3, $4)`,
      [organizationId, `${org.licence}-licence.png`, PLACEHOLDER_PNG.length, PLACEHOLDER_PNG],
    );

    console.log(`  + organization ${org.name} (${org.status})`);
  }

  const userExisting = await db.query<{ id: string }>("SELECT id FROM users WHERE lower(email) = $1", [
    org.email.toLowerCase(),
  ]);
  let userId: string;
  if (userExisting.rows.length > 0) {
    userId = userExisting.rows[0].id;
  } else {
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO users (role, email, phone, password_hash, full_name, status, organization_id, preferred_language)
       VALUES ($1,$2,$3,$4,$5,'active',$6,'en')
       RETURNING id`,
      [org.type, org.email.toLowerCase(), org.phone, passwordHash, org.representative, organizationId],
    );
    userId = inserted.rows[0].id;
    console.log(`  + user ${org.email}`);
  }

  // One history row per seeded organization so G-04 and A-02 have content.
  const history = await db.query<{ id: string }>(
    "SELECT id FROM verification_history WHERE organization_id = $1",
    [organizationId],
  );
  if (history.rows.length === 0 && org.status !== "pending") {
    const admin = await db.query<{ id: string }>("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    await db.query(
      `INSERT INTO verification_history (organization_id, admin_user_id, decision, reason)
       VALUES ($1, $2, $3, $4)`,
      [
        organizationId,
        admin.rows[0]?.id ?? null,
        org.status === "verified" ? "approved" : "rejected",
        org.reason ?? null,
      ],
    );
  }

  // A registration notification for the organization user (G-05).
  const notification = await db.query<{ id: string }>(
    "SELECT id FROM notifications WHERE user_id = $1 LIMIT 1",
    [userId],
  );
  if (notification.rows.length === 0) {
    const copy =
      org.status === "verified"
        ? {
            titleEn: "Registration approved",
            titleUr: "رجسٹریشن منظور ہو گئی",
            bodyEn: "Your organization is verified. You can now use its operational features.",
            bodyUr: "آپ کی تنظیم تصدیق ہو گئی۔ اب آپ اس کی آپریشنل خصوصیات استعمال کر سکتے ہیں۔",
          }
        : org.status === "pending"
          ? {
              titleEn: "Registration received",
              titleUr: "رجسٹریشن موصول ہو گئی",
              bodyEn: "Your registration is Pending until an administrator reviews it.",
              bodyUr: "منتظم کے جائزے تک آپ کی رجسٹریشن زیرِ التوا ہے۔",
            }
          : {
              titleEn: "Registration rejected",
              titleUr: "رجسٹریشن مسترد ہو گئی",
              bodyEn: org.reason ?? "The registration was rejected.",
              bodyUr: org.reason ?? "رجسٹریشن مسترد کر دی گئی۔",
            };

    await db.query(
      `INSERT INTO notifications (user_id, category, title_en, title_ur, body_en, body_ur, link)
       VALUES ($1, 'verification', $2, $3, $4, $5, '/status')`,
      [userId, copy.titleEn, copy.titleUr, copy.bodyEn, copy.bodyUr],
    );
  }
}

async function ensureDonor(db: Awaited<ReturnType<typeof connect>>, passwordHash: string): Promise<void> {
  const phone = "+923009876543";
  const existing = await db.query<{ id: string }>("SELECT id FROM users WHERE phone = $1", [phone]);
  if (existing.rows.length > 0) {
    console.log("  = donor already exists");
    return;
  }

  const user = await db.query<{ id: string }>(
    `INSERT INTO users (role, phone, password_hash, full_name, status, preferred_language)
     VALUES ('donor', $1, $2, $3, 'active', 'en')
     RETURNING id`,
    [phone, passwordHash, "Ali Raza"],
  );

  await db.query(
    `INSERT INTO donors
       (user_id, name, mobile, blood_group, area, availability,
        contact_platform, contact_sms, contact_whatsapp,
        notify_urgent, notify_campaigns, preferred_language, consent_share_contact_at)
     VALUES ($1, $2, $3, 'O-', 'Saddar', 'available', true, true, false, true, true, 'en', now())`,
    [user.rows[0].id, "Ali Raza", phone],
  );

  await db.query(
    `INSERT INTO notifications (user_id, category, title_en, title_ur, body_en, body_ur, link)
     VALUES ($1, 'account', 'Welcome to Wasl', 'واصل میں خوش آمدید',
             'Complete your profile to be considered for nearby requests and campaigns.',
             'قریبی درخواستوں اور مہموں کے لیے زیرِ غور آنے کے لیے اپنا پروفائل مکمل کریں۔',
             '/donor/profile')`,
    [user.rows[0].id],
  );

  console.log(`  + donor ${phone}`);
}

async function adminQueueNotification(db: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const admin = await db.query<{ id: string }>("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (admin.rows.length === 0) return;
  const existing = await db.query<{ id: string }>(
    "SELECT id FROM notifications WHERE user_id = $1 AND category = 'general' LIMIT 1",
    [admin.rows[0].id],
  );
  if (existing.rows.length > 0) return;

  await db.query(
    `INSERT INTO notifications (user_id, category, title_en, title_ur, body_en, body_ur, link)
     VALUES ($1, 'general', 'Registrations waiting for review', 'جائزے کے لیے رجسٹریشنز زیرِ التوا',
             'There are organizations waiting for verification.',
             'کچھ تنظیمیں تصدیق کے انتظار میں ہیں۔', '/admin/verifications')`,
    [admin.rows[0].id],
  );
}

//Member 2 Sprint 1: A-04 campaign review

async function ensureCampaign(db: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const org = await db.query<{ id: string }>(
    "SELECT id FROM organizations WHERE lower(official_email) = 'organizer@demo.wasl' LIMIT 1",
  );
  const organizationId = org.rows[0]?.id;
  if (!organizationId) return;

  const existing = await db.query<{ id: string }>(
    "SELECT id FROM campaigns WHERE organization_id = $1 LIMIT 1",
    [organizationId],
  );
  if (existing.rows.length > 0) {
    console.log("  = campaign already exists");
    return;
  }

  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 4 * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO campaigns
       (organization_id, title_en, title_ur, description_en, description_ur,
        starts_at, ends_at, venue, area, target_groups, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::text[], 'pending_approval')`,
    [
      organizationId,
      "Clifton Community Blood Drive",
      "کلفٹن کمیونٹی بلڈ ڈرائیو",
      "A community donation drive open to walk-in donors.",
      "عطیہ دہندگان کے لیے کھلی کمیونٹی ڈرائیو۔",
      startsAt.toISOString(),
      endsAt.toISOString(),
      "Clifton Community Hall",
      "Clifton",
      '{"O+","O-","B+"}',
    ],
  );
  console.log("  + campaign awaiting review (A-04)");
}

//Member 4 Sprint 1: demo campaigns for D-05 / D-06 / O-02 / O-03 and demo history for D-04

async function ensureMember4Demo(db: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const org = await db.query<{ id: string }>(
    "SELECT id FROM organizations WHERE lower(official_email) = 'organizer@demo.wasl' LIMIT 1",
  );
  const organizationId = org.rows[0]?.id;
  if (!organizationId) return;

  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const drives = [
    // Upcoming approved drives (the two rows drawn on wireframe D-05).
    { en: "Drive - Univ.", ur: "ڈرائیو - یونیورسٹی", venue: "University Main Hall", area: "Gulshan-e-Iqbal", start: 3 * day, length: 5 * hour, groups: '{}' },
    { en: "Drive - Mosque", ur: "ڈرائیو - مسجد", venue: "Jamia Masjid Courtyard", area: "Saddar", start: 10 * day, length: 4 * hour, groups: '{"O-","O+"}' },
    // A drive that is under way now, so the completion form (O-03) can be tried straight away.
    { en: "Drive - Library", ur: "ڈرائیو - لائبریری", venue: "Central Library", area: "Clifton", start: -1 * hour, length: 7 * hour, groups: '{}' },
  ];
  for (const drive of drives) {
    const exists = await db.query("SELECT 1 FROM campaigns WHERE organization_id = $1 AND title_en = $2", [
      organizationId,
      drive.en,
    ]);
    if (exists.rows.length > 0) continue;
    const startsAt = new Date(Date.now() + drive.start);
    await db.query(
      `INSERT INTO campaigns
         (organization_id, title_en, title_ur, description_en, description_ur, starts_at, ends_at,
          venue, area, target_groups, contact_phone, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::text[], '+923001112223', 'approved')`,
      [
        organizationId,
        drive.en,
        drive.ur,
        "Walk-in blood donation. Please bring your CNIC and eat before you donate.",
        "براہِ کرم اپنا شناختی کارڈ ساتھ لائیں اور عطیہ سے پہلے کچھ کھا لیں۔",
        startsAt.toISOString(),
        new Date(startsAt.getTime() + drive.length).toISOString(),
        drive.venue,
        drive.area,
        drive.groups,
      ],
    );
    console.log(`  + campaign ${drive.en}`);
  }

  const donor = await db.query<{ id: string }>("SELECT id FROM donors WHERE mobile = '+923009876543' LIMIT 1");
  const donorId = donor.rows[0]?.id;
  if (!donorId) return;
  const has = await db.query("SELECT 1 FROM donation_history WHERE donor_id = $1 LIMIT 1", [donorId]);
  if (has.rows.length > 0) return;
  await db.query(
    `INSERT INTO donation_history (donor_id, donated_on, place, source, recorded_by_organization_id)
     VALUES ($1, DATE '2026-01-12', 'Aga Khan University Hospital', 'self_reported', NULL),
            ($1, DATE '2026-06-03', 'Community drive, Saddar', 'recorded_by_org', $2)`,
    [donorId, organizationId],
  );
  console.log("  + donor history (2 donations)");
}

//Member 2 Sprint 2: A-01 inventory dashboard, 15.5 dashboard demo data, 16.7 demo flags.
//Idempotent: existing batches/flags are left alone so re-seeding does not duplicate them.
async function ensureMember2Demo(db: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const admin = await db.query<{ id: string }>("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  const adminId = admin.rows[0]?.id ?? null;

  const banks = await db.query<{ id: string }>(
    `SELECT id FROM organizations
      WHERE type = 'blood_bank' AND verification_status = 'verified'
      ORDER BY lower(official_email)`,
  );

  const demoBatches = [
    { group: "O-", component: "Red blood cells", units: 40, days: 5, status: "approved" },
    { group: "O+", component: "Red blood cells", units: 30, days: 20, status: "approved" },
    { group: "A+", component: "Whole blood", units: 12, days: 3, status: "approved" },
    { group: "B+", component: "Platelets", units: 4, days: 1, status: "approved" },
    { group: "AB-", component: "Plasma", units: 20, days: 25, status: "approved" },
    { group: "O-", component: "Whole blood", units: 8, days: 10, status: "awaiting_testing" },
  ];

  for (const [bankIndex, bank] of banks.rows.entries()) {
    const existing = await db.query<{ count: string }>(
      "SELECT count(*)::text AS count FROM inventory_batches WHERE organization_id = $1",
      [bank.id],
    );
    if (Number(existing.rows[0]?.count ?? 0) > 0) {
      console.log("  = inventory batches already exist");
      continue;
    }

    for (const [batchIndex, batch] of demoBatches.entries()) {
      const expiresAt = new Date(Date.now() + (batch.days + bankIndex + batchIndex) * 86_400_000);
      const inserted = await db.query<{ id: string }>(
        `INSERT INTO inventory_batches
           (organization_id, blood_group, component, units, status, expires_at, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [bank.id, batch.group, batch.component, batch.units, batch.status, expiresAt.toISOString(), adminId],
      );
      await db.query(
        `INSERT INTO inventory_movements
           (batch_id, organization_id, movement_type, quantity, actor_user_id)
         VALUES ($1, $2, 'added', $3, $4)`,
        [inserted.rows[0].id, bank.id, batch.units, adminId],
      );
    }
    console.log("  + inventory batches for the administrator dashboard");
  }

  const donor = await db.query<{ id: string }>("SELECT id FROM users WHERE role = 'donor' LIMIT 1");
  const reporterId = donor.rows[0]?.id ?? null;
  if (!reporterId) return;

  const flagCount = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM flags");
  if (Number(flagCount.rows[0]?.count ?? 0) > 0) {
    console.log("  = flags already exist");
    return;
  }

  const campaign = await db.query<{ id: string; title_en: string }>(
    `SELECT id, title_en
       FROM campaigns
      WHERE status = 'approved' AND starts_at > now()
      ORDER BY starts_at ASC
      LIMIT 1`,
  );
  if (campaign.rows[0]) {
    await db.query(
      `INSERT INTO flags (reporter_user_id, entity_type, entity_id, entity_label, reason)
       VALUES ($1, 'campaign', $2, $3, $4)`,
      [reporterId, campaign.rows[0].id, campaign.rows[0].title_en, "The venue details look wrong."],
    );
  }

  const organization = await db.query<{ id: string; name: string }>(
    "SELECT id, name FROM organizations WHERE type = 'donation_org' AND verification_status = 'verified' LIMIT 1",
  );
  if (organization.rows[0]) {
    await db.query(
      `INSERT INTO flags (reporter_user_id, entity_type, entity_id, entity_label, reason)
       VALUES ($1, 'organization', $2, $3, $4)`,
      [reporterId, organization.rows[0].id, organization.rows[0].name, "The organizer did not answer my call."],
    );
  }
  console.log("  + demo flags for the administrator queue");
}

/**
 * Member 5, Sprint 2 (Module 10.12): demo blood requests for hospital@demo.wasl, one in each status, so
 * H-01, H-04, H-05, H-06 and H-07 and the administrator request report (A-07) show real data straight away.
 * Idempotent: nothing is added once the demo hospital has any request. Dates are relative to the moment
 * the seed runs, so a `pnpm db:reset` followed by `pnpm db:seed` always gives fresh, still-open requests.
 * Donor responses and bank offers belong to Modules 13 and 12 and are not seeded here.
 */
async function ensureMember5Demo(db: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const org = await db.query<{ id: string }>(
    "SELECT id FROM organizations WHERE lower(official_email) = 'hospital@demo.wasl' LIMIT 1",
  );
  const hospitalId = org.rows[0]?.id;
  if (!hospitalId) return;
  const existing = await db.query("SELECT 1 FROM requests WHERE hospital_organization_id = $1 LIMIT 1", [hospitalId]);
  if (existing.rows.length > 0) return;

  const user = await db.query<{ id: string }>("SELECT id FROM users WHERE organization_id = $1 LIMIT 1", [hospitalId]);
  const userId = user.rows[0]?.id ?? null;
  const bank = await db.query<{ id: string }>(
    "SELECT id FROM organizations WHERE lower(official_email) = 'bank@demo.wasl' LIMIT 1",
  );
  const bankId = bank.rows[0]?.id ?? null;

  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const now = Date.now();
  const pktDay = (offsetMs: number) => new Date(now + offsetMs + 5 * hour).toISOString().slice(0, 10);
  const year = Number(pktDay(0).slice(0, 4));

  type Spec = {
    group: string;
    component: string;
    units: number;
    received: number;
    urgency: "Critical" | "Urgent" | "Planned";
    status: "open" | "partially_fulfilled" | "fulfilled" | "cancelled" | "expired";
    createdAgo: number;
    neededIn: number;
    deliveryIn: number;
    person: string;
    phone: string;
    bank: boolean;
    reason?: string;
  };
  const specs: Spec[] = [
    // The request drawn on the wireframes: O- red blood cells, Critical, with the collection bank chosen.
    { group: "O-", component: "Red blood cells", units: 4, received: 0, urgency: "Critical", status: "open", createdAgo: 2 * hour, neededIn: 2 * day, deliveryIn: 1 * day, person: "Dr Ayesha Khan", phone: "+923001234567", bank: true },
    { group: "O-", component: "Red blood cells", units: 3, received: 1, urgency: "Urgent", status: "partially_fulfilled", createdAgo: 1 * day, neededIn: 3 * day, deliveryIn: 2 * day, person: "Dr Ayesha Khan", phone: "+923001234567", bank: true },
    { group: "A+", component: "Platelets", units: 2, received: 0, urgency: "Planned", status: "open", createdAgo: 3 * hour, neededIn: 14 * day, deliveryIn: 10 * day, person: "Nurse Sana Malik", phone: "+923211112223", bank: false },
    { group: "B+", component: "Whole blood", units: 2, received: 2, urgency: "Urgent", status: "fulfilled", createdAgo: 5 * day, neededIn: 1 * day, deliveryIn: 0, person: "Dr Ayesha Khan", phone: "+923001234567", bank: true },
    { group: "AB-", component: "Plasma", units: 1, received: 0, urgency: "Planned", status: "cancelled", createdAgo: 4 * day, neededIn: 6 * day, deliveryIn: 5 * day, person: "Nurse Sana Malik", phone: "+923211112223", bank: false, reason: "Blood received from another source" },
    { group: "O+", component: "Red blood cells", units: 2, received: 0, urgency: "Urgent", status: "expired", createdAgo: 3 * day, neededIn: -1 * day, deliveryIn: -1 * day, person: "Dr Ayesha Khan", phone: "+923001234567", bank: false },
  ];

  let n = 0;
  for (const spec of specs) {
    n += 1;
    const number = `REQ-${year}-${String(n).padStart(4, "0")}`;
    const created = new Date(now - spec.createdAgo).toISOString();
    const needed = new Date(now + spec.neededIn).toISOString();
    const closedAt = new Date(now - Math.floor(spec.createdAgo / 2)).toISOString();
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO requests
         (request_number, hospital_organization_id, created_by, blood_group, component, units, units_received,
          urgency, status, needed_by, delivery_date, contact_person, contact_phone, collection_bank_id,
          created_at, updated_at, fulfilled_at, cancelled_at, cancel_reason, expired_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11::date, $12, $13, $14,
               $15::timestamptz, $15::timestamptz,
               CASE WHEN $9 = 'fulfilled' THEN $16::timestamptz END,
               CASE WHEN $9 = 'cancelled' THEN $16::timestamptz END,
               $17,
               CASE WHEN $9 = 'expired' THEN $10::timestamptz END)
       RETURNING id`,
      [
        number,
        hospitalId,
        userId,
        spec.group,
        spec.component,
        spec.units,
        spec.received,
        spec.urgency,
        spec.status,
        needed,
        pktDay(spec.deliveryIn),
        spec.person,
        spec.phone,
        spec.bank ? bankId : null,
        created,
        closedAt,
        spec.reason ?? null,
      ],
    );
    const id = inserted.rows[0].id;
    await db.query(
      `INSERT INTO request_history (request_id, event, from_status, to_status, details, actor_user_id, created_at)
       VALUES ($1, 'created', NULL, 'open', $2::jsonb, $3, $4::timestamptz)`,
      [id, JSON.stringify({ bloodGroup: spec.group, component: spec.component, units: spec.units, urgency: spec.urgency }), userId, created],
    );
    if (spec.status !== "open") {
      const details =
        spec.status === "partially_fulfilled"
          ? { unitsReceived: spec.received, units: spec.units }
          : spec.status === "fulfilled"
            ? { units: spec.units }
            : spec.status === "expired"
              ? { automatic: true }
              : {};
      await db.query(
        `INSERT INTO request_history (request_id, event, from_status, to_status, reason, details, actor_user_id, created_at)
         VALUES ($1, 'status_changed', 'open', $2, $3, $4::jsonb, $5, $6::timestamptz)`,
        [
          id,
          spec.status,
          spec.status === "cancelled" ? spec.reason ?? null : spec.status === "expired" ? "needed_by_passed" : null,
          JSON.stringify(details),
          spec.status === "expired" ? null : userId,
          closedAt,
        ],
      );
    }
  }
  await db.query(
    `INSERT INTO request_counters (year, last_value) VALUES ($1, $2)
     ON CONFLICT (year) DO UPDATE SET last_value = GREATEST(request_counters.last_value, EXCLUDED.last_value)`,
    [year, n],
  );
  console.log(`  + ${n} demo blood requests (open, partially fulfilled, fulfilled, cancelled, expired)`);
}

/**
 * Member 3 Sprint 2 (12.6): one demo bank offer on an open request, without a reservation,
 * so the hospital's H-05 "Bank offers" panel and the bank's B-06 "Your offer" state are not
 * empty after a fresh seed. Idempotent: skipped when any offer already exists, when no open
 * request matches an approved batch, or before migration 013 has run.
 */
async function ensureOfferDemo(db: Awaited<ReturnType<typeof connect>>): Promise<void> {
  const table = await db.query<{ present: string | null }>(
    "SELECT to_regclass('public.request_offers')::text AS present",
  );
  if (!table.rows[0]?.present) return;

  const existing = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM request_offers");
  if (Number(existing.rows[0]?.count ?? 0) > 0) {
    console.log("  = bank offers already exist");
    return;
  }

  const open = await db.query<{
    id: string;
    blood_group: string;
    component: string;
    units: number | string;
    units_received: number | string;
  }>(
    `SELECT id, blood_group, component, units, units_received
       FROM requests
      WHERE status IN ('open', 'partially_fulfilled')
      ORDER BY needed_by ASC
      LIMIT 1`,
  );
  const request = open.rows[0];
  if (!request) return;

  const remaining = Number(request.units) - Number(request.units_received);
  if (remaining <= 0) return;

  const batch = await db.query<{ id: string; organization_id: string; units: number | string }>(
    `SELECT b.id, b.organization_id, b.units
       FROM inventory_batches b
       JOIN organizations o ON o.id = b.organization_id
      WHERE o.type = 'blood_bank'
        AND o.verification_status = 'verified'
        AND b.archived_at IS NULL
        AND b.status = 'approved'
        AND b.expires_at > now()
        AND b.blood_group = $1
        AND b.component = $2
      ORDER BY b.expires_at ASC
      LIMIT 1`,
    [request.blood_group, request.component],
  );
  const match = batch.rows[0];
  if (!match) return;

  const units = Math.min(2, remaining, Number(match.units));
  if (units < 1) return;

  await db.query(
    `INSERT INTO request_offers
       (request_id, bank_organization_id, units, reserved_units, status, note)
     VALUES ($1, $2, $3, 0, 'offered', 'Demo offer (no reservation)')`,
    [request.id, match.organization_id, units],
  );
  console.log("  + demo bank offer on an open request");
}

/**
 * Member 4 Sprint 2 (13.12): demo donors for matching. Different blood groups, areas, availability,
 * contact choices and last-donation dates, so every matching rule can be seen on screen:
 * compatible and incompatible groups, near and far areas, an Unavailable donor, a donor with urgent
 * notices off, and a donor who gave blood recently (inside the 90-day interval: visible, not notified).
 * The match rows themselves are created by the app the first time a donor or hospital page loads.
 */
async function ensureMember4Matching(db: Awaited<ReturnType<typeof connect>>, passwordHash: string): Promise<void> {
  type Demo = {
    phone: string;
    name: string;
    group: string;
    area: string;
    availability: "available" | "not_available";
    urgent: boolean;
    lastDonationDaysAgo: number | null;
  };
  const donors: Demo[] = [
    { phone: "+923001110001", name: "Sara Ahmed", group: "O-", area: "Clifton", availability: "available", urgent: true, lastDonationDaysAgo: 200 },
    { phone: "+923001110002", name: "Bilal Khan", group: "O+", area: "Gulshan-e-Iqbal", availability: "available", urgent: true, lastDonationDaysAgo: 120 },
    { phone: "+923001110003", name: "Hina Siddiqui", group: "A+", area: "DHA", availability: "available", urgent: true, lastDonationDaysAgo: null },
    { phone: "+923001110004", name: "Omar Farooq", group: "O-", area: "Malir", availability: "available", urgent: true, lastDonationDaysAgo: 30 },
    { phone: "+923001110005", name: "Zainab Malik", group: "O-", area: "PECHS", availability: "not_available", urgent: true, lastDonationDaysAgo: 150 },
    { phone: "+923001110006", name: "Danish Raza", group: "O-", area: "Korangi", availability: "available", urgent: false, lastDonationDaysAgo: 100 },
    { phone: "+923001110007", name: "Farah Noor", group: "B+", area: "Saddar", availability: "available", urgent: true, lastDonationDaysAgo: 365 },
    { phone: "+923001110008", name: "Imran Shah", group: "AB+", area: "Clifton", availability: "available", urgent: true, lastDonationDaysAgo: 90 },
  ];
  let added = 0;
  for (const demo of donors) {
    const existing = await db.query("SELECT 1 FROM users WHERE phone = $1", [demo.phone]);
    if (existing.rows.length > 0) continue;
    const user = await db.query<{ id: string }>(
      `INSERT INTO users (role, phone, password_hash, full_name, status, preferred_language)
       VALUES ('donor', $1, $2, $3, 'active', 'en') RETURNING id`,
      [demo.phone, passwordHash, demo.name],
    );
    const donor = await db.query<{ id: string }>(
      `INSERT INTO donors
         (user_id, name, mobile, blood_group, area, availability, contact_platform, contact_sms, contact_whatsapp,
          notify_urgent, notify_campaigns, preferred_language, consent_share_contact_at)
       VALUES ($1, $2, $3, $4, $5, $6, true, true, false, $7, true, 'en', now())
       RETURNING id`,
      [user.rows[0].id, demo.name, demo.phone, demo.group, demo.area, demo.availability, demo.urgent],
    );
    if (demo.lastDonationDaysAgo !== null) {
      await db.query(
        `INSERT INTO donation_history (donor_id, donated_on, place, source)
         VALUES ($1, (now() - ($2 || ' days')::interval)::date, 'Demo blood bank', 'self_reported')`,
        [donor.rows[0].id, String(demo.lastDonationDaysAgo)],
      );
    }
    added += 1;
  }
  if (added > 0) console.log(`  + ${added} demo donors for matching (pw ${DEMO_PASSWORD}, phones +92300111000N)`);
}

async function main() {
  const db = await connect();
  try {
    console.log("Applying migrations…");
    const applied = await migrate(db);
    console.log(applied.length === 0 ? "  schema already up to date" : `  applied ${applied.join(", ")}`);

    console.log("Seeding…");
    await ensureAdmin(db);
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    for (const org of ORGANIZATIONS) {
      await ensureOrganization(db, org, passwordHash);
    }
    await ensureCampaign(db); //Member 2 Sprint 1: A-04 campaign review
    await ensureDonor(db, passwordHash);
    await ensureMember4Demo(db); //Member 4 Sprint 1: D-04..D-06, O-02, O-03
    await ensureMember2Demo(db); //Member 2 Sprint 2: A-01 dashboard batches and A-05 demo flags
    await ensureMember5Demo(db); //Member 5 Sprint 2: H-01, H-04..H-07 demo blood requests
    await ensureMember4Matching(db, passwordHash); //Member 4 Sprint 2: Module 13 demo donors
    await ensureOfferDemo(db); //Member 3 Sprint 2: Module 12 demo bank offer
    await adminQueueNotification(db);

    console.log("");
    console.log("Demo accounts");
    console.log(`  Administrator : ${(process.env.ADMIN_EMAIL || "admin@wasl.pk")} / ${process.env.ADMIN_PASSWORD || "WaslAdmin#2026"}`);
    console.log(`  Hospital      : hospital@demo.wasl / ${DEMO_PASSWORD}`);
    console.log(`  Blood bank    : bank@demo.wasl / ${DEMO_PASSWORD}`);
    console.log(`  Blood bank 2  : bank2@demo.wasl / ${DEMO_PASSWORD}  (TEST bank, for 4.7 transfers)`);
    console.log(`  Organizer     : organizer@demo.wasl / ${DEMO_PASSWORD}`);
    console.log(`  Pending org   : pending@demo.wasl / ${DEMO_PASSWORD}   (stays on G-04)`);
    console.log(`  Rejected org  : rejected@demo.wasl / ${DEMO_PASSWORD}  (stays on G-04)`);
    console.log(`  Donor         : +923009876543 / ${DEMO_PASSWORD}`);
  } finally {
    await db.close();
  }
}

await main();
