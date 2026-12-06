import "server-only";

import { query } from "@/lib/db";
import { sendSms } from "@/lib/messaging";
import { createNotification } from "@/lib/notifications";
import {
  buildRequestNotification,
  categoryFor,
  dedupeKeyFor,
  externalChannels,
  shouldRetryDelivery,
  type BankOfferNotice,
  type ChannelPrefs,
  type DonorResponseNotice,
  type NotificationAudience,
  type RequestNotificationEvent,
  type RequestNotificationRequest,
} from "./request-events";

/**
 * Module 14 - request notification service (Sprint 2).
 *
 * Other modules call the high-level functions below; this file turns a request
 * event into:
 *   - one in-platform notification row per recipient (FR-NOT-04),
 *   - SMS attempts where the recipient enabled SMS and the urgency allows it
 *     (FR-NOT-05/07, A-24),
 *   - a delivery row per external channel with retry bookkeeping (FR-NOT-10).
 *
 * The request module (Module 10) owns the request data. This service only needs
 * the notification payload, so it works before and after that module lands.
 */

type Language = "en" | "ur";

export interface RequestNotificationRecipient {
  userId: string;
  audience: NotificationAudience;
  phone: string | null;
  language: Language;
  prefs: ChannelPrefs;
}

type NotificationRowResult = { id: string; created: boolean };

function smsText(event: RequestNotificationEvent, language: Language): string {
  const content = buildRequestNotification(event);
  return `${language === "ur" ? content.titleUr : content.titleEn} - ${
    language === "ur" ? content.bodyUr : content.bodyEn
  }`;
}

async function recordDelivery(
  notificationId: string,
  channel: "sms" | "whatsapp",
  status: "sent" | "delivered" | "failed",
  provider: string,
  error: string | null,
): Promise<void> {
  await query(
    `INSERT INTO notification_deliveries
       (notification_id, channel, status, attempts, provider, last_error, first_failed_at)
     VALUES ($1, $2, $3, 1, $4, $5, CASE WHEN $3 = 'failed' THEN now() ELSE NULL END)
     ON CONFLICT (notification_id, channel) DO UPDATE SET
       attempts       = notification_deliveries.attempts + 1,
       status         = EXCLUDED.status,
       provider       = EXCLUDED.provider,
       last_error     = EXCLUDED.last_error,
       last_attempt_at = now(),
       first_failed_at = COALESCE(notification_deliveries.first_failed_at, EXCLUDED.first_failed_at)`,
    [notificationId, channel, status, provider, error],
  );
}

async function setDeliveryStatus(
  notificationId: string,
  status: "in_platform" | "sent" | "failed",
): Promise<void> {
  await query("UPDATE notifications SET delivery_status = $2 WHERE id = $1", [notificationId, status]);
}

/**
 * Writes the in-platform row and attempts every external channel selected for
 * the recipient. Returns true when a new notification was created (dedupe hits
 * are skipped, so a repeated trigger never duplicates notices).
 */
async function deliver(
  event: RequestNotificationEvent,
  recipients: RequestNotificationRecipient[],
  version: string,
): Promise<number> {
  const content = buildRequestNotification(event);
  let created = 0;

  for (const recipient of recipients) {
    const dedupeKey = dedupeKeyFor(event, version, recipient.userId);
    const result = (await createNotification({
      userId: recipient.userId,
      category: categoryFor(event),
      titleEn: content.titleEn,
      titleUr: content.titleUr,
      bodyEn: content.bodyEn,
      bodyUr: content.bodyUr,
      link: content.link,
      requestId: event.request.requestId,
      dedupeKey,
    })) as NotificationRowResult;

    if (!result.created) continue;
    created += 1;

    const channels = externalChannels(event, recipient.audience, recipient.prefs);
    let anySent = false;
    let anyFailed = false;

    for (const channel of channels) {
      if (channel === "sms") {
        if (!recipient.phone) {
          await recordDelivery(result.id, "sms", "failed", "none", "missing_phone");
          anyFailed = true;
          continue;
        }
        const sms = await sendSms(recipient.phone, smsText(event, recipient.language));
        const ok = sms.status === "sent" || sms.status === "dev_outbox";
        await recordDelivery(result.id, "sms", ok ? "sent" : "failed", sms.provider, sms.error ?? null);
        if (ok) anySent = true;
        else anyFailed = true;
      } else if (channel === "whatsapp") {
        // PowerShell 2026: no WhatsApp provider is configured (IR-06); the
        // delivery row records the honest status so it can be retried later.
        await recordDelivery(result.id, "whatsapp", "failed", "none", "whatsapp_not_configured");
        anyFailed = true;
      }
    }

    if (anySent) await setDeliveryStatus(result.id, "sent");
    else if (anyFailed) await setDeliveryStatus(result.id, "failed");
  }

  return created;
}

/** Donors who can receive request notices (active, not deleted). */
export async function getDonorRecipients(
  userIds: string[],
  options: { requireUrgentNotices?: boolean } = {},
): Promise<RequestNotificationRecipient[]> {
  if (userIds.length === 0) return [];
  const { rows } = await query<{
    user_id: string;
    mobile: string;
    contact_sms: boolean;
    contact_whatsapp: boolean;
    preferred_language: Language;
    notify_urgent: boolean;
  }>(
    `SELECT d.user_id, d.mobile, d.contact_sms, d.contact_whatsapp,
            d.preferred_language, d.notify_urgent
       FROM donors d
       JOIN users u ON u.id = d.user_id
      WHERE d.user_id = ANY($1::uuid[])
        AND u.status = 'active'
        AND d.deleted_at IS NULL`,
    [userIds],
  );
  return rows
    .filter((row) => !options.requireUrgentNotices || row.notify_urgent)
    .map((row) => ({
      userId: row.user_id,
      audience: "donor" as const,
      phone: row.mobile,
      language: row.preferred_language,
      prefs: { sms: row.contact_sms, whatsapp: row.contact_whatsapp },
    }));
}

/** Staff of verified blood banks; SMS only when the bank enabled it (B-05). */
export async function getBankRecipients(organizationIds: string[]): Promise<RequestNotificationRecipient[]> {
  if (organizationIds.length === 0) return [];
  const { rows } = await query<{
    id: string;
    phone: string | null;
    preferred_language: Language;
    sms_alerts: boolean;
  }>(
    `SELECT u.id, u.phone, u.preferred_language, COALESCE(bms.sms_alerts, false) AS sms_alerts
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       LEFT JOIN bank_monitoring_settings bms ON bms.organization_id = u.organization_id
      WHERE u.organization_id = ANY($1::uuid[])
        AND u.status = 'active'
        AND o.verification_status = 'verified'`,
    [organizationIds],
  );
  return rows.map((row) => ({
    userId: row.id,
    audience: "bank" as const,
    phone: row.phone,
    language: row.preferred_language,
    prefs: { sms: row.sms_alerts, whatsapp: false },
  }));
}

/** Hospital staff (or a designated collection bank) - in-platform only for now. */
export async function getHospitalRecipients(
  organizationIds: string[],
): Promise<RequestNotificationRecipient[]> {
  if (organizationIds.length === 0) return [];
  const { rows } = await query<{ id: string; phone: string | null; preferred_language: Language }>(
    `SELECT u.id, u.phone, u.preferred_language
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
      WHERE u.organization_id = ANY($1::uuid[])
        AND u.status = 'active'
        AND o.verification_status = 'verified'`,
    [organizationIds],
  );
  return rows.map((row) => ({
    userId: row.id,
    audience: "hospital" as const,
    phone: row.phone,
    language: row.preferred_language,
    prefs: { sms: false, whatsapp: false },
  }));
}

/** Mixed recipients for edit/closure notices (donors who responded + notified banks). */
export async function getChangedRequestRecipients(
  donorUserIds: string[],
  bankOrganizationIds: string[],
): Promise<RequestNotificationRecipient[]> {
  const [donors, banks] = await Promise.all([
    getDonorRecipients(donorUserIds),
    getBankRecipients(bankOrganizationIds),
  ]);
  // One user may appear in both lists; keep the first (donor preferences) and
  // deduplicate by user id so the same person never gets the notice twice.
  const seen = new Set<string>();
  const recipients: RequestNotificationRecipient[] = [];
  for (const recipient of [...donors, ...banks]) {
    if (seen.has(recipient.userId)) continue;
    seen.add(recipient.userId);
    recipients.push(recipient);
  }
  return recipients;
}

/**
 * FR-REQ-07 / FR-NOT-08: notify the verified blood banks that hold matching stock
 * about a new request. The caller (Module 11) supplies the matching bank ids.
 */
export async function notifyBanksOfNewRequest(
  request: RequestNotificationRequest,
  bankOrganizationIds: string[],
): Promise<number> {
  const recipients = await getBankRecipients(bankOrganizationIds);
  return deliver({ kind: "new_request", request }, recipients, "created");
}

/**
 * FR-DON-07 / FR-NOT-08: notify potential donor matches. Planned requests never
 * produce donor notices; the caller passes the matched donors for Critical/Urgent.
 */
export async function notifyDonorsOfMatch(
  request: RequestNotificationRequest,
  donorUserIds: string[],
): Promise<number> {
  if (request.urgency === "Planned") return 0;
  const recipients = await getDonorRecipients(donorUserIds, { requireUrgentNotices: true });
  return deliver({ kind: "donor_match", request }, recipients, "match");
}

/** FR-NOT-02: a donor responded; tell the requesting hospital (and collection bank). */
export async function notifyHospitalOfResponse(
  request: RequestNotificationRequest,
  hospitalOrganizationIds: string[],
  donor: DonorResponseNotice,
  responseVersion: string,
): Promise<number> {
  const recipients = await getHospitalRecipients(hospitalOrganizationIds);
  return deliver({ kind: "donor_response", request, donor }, recipients, responseVersion);
}

/** FR-NOT-02: a bank offered units; tell the requesting hospital. */
export async function notifyHospitalOfOffer(
  request: RequestNotificationRequest,
  hospitalOrganizationIds: string[],
  offer: BankOfferNotice,
  offerVersion: string,
): Promise<number> {
  const recipients = await getHospitalRecipients(hospitalOrganizationIds);
  return deliver({ kind: "bank_offer", request, offer }, recipients, offerVersion);
}

/**
 * FR-NOT-09: the request was edited or closed. Notify donors who responded and
 * the banks that were notified. `version` must change for a genuine update.
 */
export async function notifyRequestChanged(
  request: RequestNotificationRequest,
  input: {
    donorUserIds: string[];
    bankOrganizationIds: string[];
    kind: "request_updated" | "request_closed";
    status: string;
    reason?: string | null;
    version: string;
  },
): Promise<number> {
  const recipients = await getChangedRequestRecipients(input.donorUserIds, input.bankOrganizationIds);
  return deliver(
    { kind: input.kind, request, status: input.status, reason: input.reason ?? null },
    recipients,
    input.version,
  );
}

/**
 * FR-NOT-10: retry failed SMS deliveries up to three times inside the five-minute
 * window. Safe to call from a lazy sweep or a script; returns the number of
 * delivery rows retried.
 */
export async function retryFailedRequestDeliveries(
  now: Date = new Date(),
  limit = 25,
): Promise<number> {
  const { rows } = await query<{
    delivery_id: string;
    attempts: number | string;
    first_failed_at: Date | string | null;
    phone: string | null;
    preferred_language: Language;
    title_en: string;
    title_ur: string;
    body_en: string | null;
    body_ur: string | null;
  }>(
    `SELECT nd.id AS delivery_id, nd.attempts, nd.first_failed_at,
            u.phone, u.preferred_language,
            n.title_en, n.title_ur, n.body_en, n.body_ur
       FROM notification_deliveries nd
       JOIN notifications n ON n.id = nd.notification_id
       JOIN users u ON u.id = n.user_id
      WHERE nd.channel = 'sms' AND nd.status = 'failed'
      ORDER BY nd.last_attempt_at ASC
      LIMIT $1`,
    [limit],
  );

  let retried = 0;
  for (const row of rows) {
    const attempts = Number(row.attempts);
    if (
      !shouldRetryDelivery({
        attempts,
        firstFailedAt: row.first_failed_at,
        now,
      })
    ) {
      continue;
    }
    if (!row.phone) continue;

    const language: Language = row.preferred_language === "ur" ? "ur" : "en";
    const text =
      language === "ur"
        ? `${row.title_ur} - ${row.body_ur ?? ""}`
        : `${row.title_en} - ${row.body_en ?? ""}`;
    const sms = await sendSms(row.phone, text);
    const ok = sms.status === "sent" || sms.status === "dev_outbox";
    await query(
      `UPDATE notification_deliveries
          SET attempts = attempts + 1,
              status = $2,
              provider = $3,
              last_error = $4,
              last_attempt_at = now()
        WHERE id = $1`,
      [row.delivery_id, ok ? "sent" : "failed", sms.provider, sms.error ?? null],
    );
    if (ok) {
      await query(
        `UPDATE notifications SET delivery_status = 'sent'
          WHERE id = (SELECT notification_id FROM notification_deliveries WHERE id = $1)`,
        [row.delivery_id],
      );
    }
    retried += 1;
  }
  return retried;
}
