/**
 * Module 14 - request-related notification rules (Sprint 2).
 *
 * Framework-free and database-free so every rule can be unit-tested with
 * `node:test` (see `tests/member-1/unit/request-notifications.test.ts`).
 *
 * SRS references:
 *  - FR-NOT-04  every notification is also stored in the notification centre
 *  - FR-NOT-05  SMS where technically feasible, respecting the recipient's channels
 *  - FR-NOT-06  WhatsApp where technically feasible
 *  - FR-NOT-07  channel policy by urgency (Critical / Urgent / Planned)      [A-24]
 *  - FR-NOT-08  request notification content and required fields             [A-16]
 *  - FR-NOT-09  edited / fulfilled / cancelled / expired notices                 [A-17]
 *  - FR-NOT-10  delivery status, retry and deduplication
 *  - FR-NOT-11  escalation batches (the transport is in the service)
 *  - FR-REQ-07  banks are notified when a request matches their stock
 *  - FR-DON-07  donor matching only for Critical and Urgent requests
 *
 * The service layer (`request-service.ts`) turns these rules into database rows
 * and SMS attempts; this module stays pure so the wording and policy are tested.
 */

import { formatDate } from "../format";

export const REQUEST_NOTIFICATION_CATEGORIES = [
  "request_broadcast",
  "request_match",
  "request_response",
  "request_offer",
  "request_updated",
  "request_closed",
] as const;

export type RequestNotificationCategory = (typeof REQUEST_NOTIFICATION_CATEGORIES)[number];

export type RequestUrgency = "Critical" | "Urgent" | "Planned";

export type RequestNotificationKind =
  | "new_request"
  | "donor_match"
  | "request_updated"
  | "request_closed"
  | "donor_response"
  | "bank_offer";

export type NotificationChannel = "platform" | "sms" | "whatsapp";

export type NotificationAudience = "donor" | "bank" | "hospital";

export interface ChannelPrefs {
  sms: boolean;
  whatsapp: boolean;
}

export interface RequestNotificationRequest {
  requestId: string;
  requestNumber: string;
  bloodGroup: string;
  component: string;
  units: number;
  urgency: RequestUrgency;
  hospitalName: string;
  hospitalVerified: boolean;
  /** ISO timestamp of the needed-by time. */
  neededBy: string;
  /** Date-only ISO value; present once the delivery-date requirement (Module 17) is delivered. */
  deliveryDate?: string | null;
  area: string;
  link: string;
}

export interface DonorResponseNotice {
  donorName: string;
  bloodGroup: string;
  area: string;
  phone: string | null;
  response: "willing" | "declined" | "withdrawn";
}

export interface BankOfferNotice {
  bankName: string;
  units: number;
  reservedUnits: number;
  phone?: string | null;
}

export type RequestNotificationEvent =
  | { kind: "new_request"; request: RequestNotificationRequest }
  | { kind: "donor_match"; request: RequestNotificationRequest }
  | { kind: "request_updated"; request: RequestNotificationRequest; status: string; reason?: string | null }
  | { kind: "request_closed"; request: RequestNotificationRequest; status: string; reason?: string | null }
  | { kind: "donor_response"; request: RequestNotificationRequest; donor: DonorResponseNotice }
  | { kind: "bank_offer"; request: RequestNotificationRequest; offer: BankOfferNotice };

export interface RequestNotificationContent {
  category: RequestNotificationCategory;
  titleEn: string;
  titleUr: string;
  bodyEn: string;
  bodyUr: string;
  link: string;
}

const URGENCY_EN: Record<RequestUrgency, string> = {
  Critical: "Critical",
  Urgent: "Urgent",
  Planned: "Planned",
};

const URGENCY_UR: Record<RequestUrgency, string> = {
  Critical: "بہت فوری",
  Urgent: "فوری",
  Planned: "منصوبہ بند",
};

const STATUS_EN: Record<string, string> = {
  open: "Open",
  partially_fulfilled: "Partially fulfilled",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
  expired: "Expired",
};

const STATUS_UR: Record<string, string> = {
  open: "کھلی",
  partially_fulfilled: "جزوی طور پر پوری",
  fulfilled: "پوری",
  cancelled: "منسوخ",
  expired: "مدت ختم",
};

function statusLabel(status: string, locale: "en" | "ur"): string {
  return locale === "ur" ? (STATUS_UR[status] ?? status) : (STATUS_EN[status] ?? status);
}

function verifiedLabel(verified: boolean, locale: "en" | "ur"): string {
  if (locale === "ur") return verified ? "تصدیق شدہ" : "غیر تصدیق شدہ";
  return verified ? "Verified" : "Not verified";
}

function dateLabel(value: string, locale: "en" | "ur"): string {
  return formatDate(value, locale);
}

/** The category stored on the notification row (used by the notification centre label). */
export function categoryFor(event: RequestNotificationEvent): RequestNotificationCategory {
  switch (event.kind) {
    case "new_request":
      return "request_broadcast";
    case "donor_match":
      return "request_match";
    case "donor_response":
      return "request_response";
    case "bank_offer":
      return "request_offer";
    case "request_updated":
      return "request_updated";
    case "request_closed":
      return "request_closed";
  }
}

export function isRequestNotificationCategory(value: string): value is RequestNotificationCategory {
  return (REQUEST_NOTIFICATION_CATEGORIES as readonly string[]).includes(value);
}

/** Dictionary key for the category label shown in the notification centre. */
export function requestCategoryLabelKey(category: RequestNotificationCategory): string {
  return `notif.category.${category}`;
}

/**
 * Which external channels this event should use for one recipient.
 * The in-platform notification is always written by the service (FR-NOT-04);
 * this function only decides SMS / WhatsApp (FR-NOT-07, A-24).
 */
export function externalChannels(
  event: RequestNotificationEvent,
  audience: NotificationAudience,
  prefs: ChannelPrefs,
): NotificationChannel[] {
  if (audience === "hospital") return [];

  if (event.kind === "new_request") {
    // Banks are told about matching stock; SMS only when the bank enabled it (B-05).
    return prefs.sms ? ["sms"] : [];
  }

  if (event.kind === "request_updated" || event.kind === "request_closed") {
    const channels: NotificationChannel[] = [];
    if (prefs.sms) channels.push("sms");
    if (audience === "donor" && prefs.whatsapp) channels.push("whatsapp");
    return channels;
  }

  // donor_match: Planned requests never trigger donor matching (FR-DON-07).
  if (event.request.urgency === "Planned") return [];
  const channels: NotificationChannel[] = [];
  if (prefs.sms) channels.push("sms");
  if (prefs.whatsapp) channels.push("whatsapp");
  return channels;
}

function requestBasicsEn(r: RequestNotificationRequest): string {
  return `${r.bloodGroup} ${r.component} — ${r.units} unit(s). ${r.hospitalName} (${verifiedLabel(
    r.hospitalVerified,
    "en",
  )}). Urgency: ${URGENCY_EN[r.urgency]}. Needed by ${dateLabel(r.neededBy, "en")}. Area: ${r.area}.`;
}

function requestBasicsUr(r: RequestNotificationRequest): string {
  return `${r.bloodGroup} ${r.component} — ${r.units} یونٹ۔ ${r.hospitalName} (${verifiedLabel(
    r.hospitalVerified,
    "ur",
  )})۔ فوری حیثیت: ${URGENCY_UR[r.urgency]}۔ ضرورت: ${dateLabel(r.neededBy, "ur")} تک۔ علاقہ: ${r.area}۔`;
}

function deliveryLine(r: RequestNotificationRequest, locale: "en" | "ur"): string {
  if (!r.deliveryDate) return "";
  return locale === "ur"
    ? ` ڈیلیوری کی تاریخ: ${dateLabel(r.deliveryDate, "ur")}۔`
    : ` Delivery date: ${dateLabel(r.deliveryDate, "en")}.`;
}

/** FR-NOT-08: the complete bilingual request notification for one event. */
export function buildRequestNotification(event: RequestNotificationEvent): RequestNotificationContent {
  const r = event.request;
  const category = categoryFor(event);

  switch (event.kind) {
    case "new_request":
      return {
        category,
        titleEn: "New blood request",
        titleUr: "خون کی نئی درخواست",
        bodyEn: `${requestBasicsEn(r)}${deliveryLine(r, "en")} Matching stock is available at your blood bank. Request ${r.requestNumber}.`,
        bodyUr: `${requestBasicsUr(r)}${deliveryLine(r, "ur")} آپ کے بلڈ بینک میں مماثل اسٹاک موجود ہے۔ درخواست ${r.requestNumber}۔`,
        link: r.link,
      };

    case "donor_match":
      return {
        category,
        titleEn: "Blood needed near you",
        titleUr: "آپ کے قریب خون کی ضرورت",
        bodyEn: `${requestBasicsEn(r)}${deliveryLine(r, "en")} You are a potential match. Open the request to respond if you can help.`,
        bodyUr: `${requestBasicsUr(r)}${deliveryLine(r, "ur")} آپ ممکنہ مماثلت ہیں۔ مدد کر سکتے ہوں تو درخواست کھول کر جواب دیں۔`,
        link: r.link,
      };

    case "request_updated":
      return {
        category,
        titleEn: "Blood request updated",
        titleUr: "خون کی درخواست میں تبدیلی",
        bodyEn: `${r.requestNumber} is now ${statusLabel(event.status, "en")}.${event.reason ? ` Reason: ${event.reason}` : ""}${deliveryLine(r, "en")}`,
        bodyUr: `${r.requestNumber} کی حیثیت اب ${statusLabel(event.status, "ur")} ہے۔${event.reason ? ` وجہ: ${event.reason}` : ""}${deliveryLine(r, "ur")}`,
        link: r.link,
      };

    case "request_closed":
      return {
        category,
        titleEn: "Blood request closed",
        titleUr: "خون کی درخواست بند",
        bodyEn: `${r.requestNumber} is now ${statusLabel(event.status, "en")}.${event.reason ? ` Reason: ${event.reason}` : ""}`,
        bodyUr: `${r.requestNumber} کی حیثیت اب ${statusLabel(event.status, "ur")} ہے۔${event.reason ? ` وجہ: ${event.reason}` : ""}`,
        link: r.link,
      };

    case "donor_response": {
      const donor = event.donor;
      const contact = donor.phone ? donor.phone : "—";
      if (donor.response === "willing") {
        return {
          category,
          titleEn: "Donor responded willing",
          titleUr: "عطیہ دہندہ نے رضامندی ظاہر کی",
          bodyEn: `${donor.donorName} (${donor.bloodGroup}, ${donor.area}) is willing to help with request ${r.requestNumber}. Contact: ${contact}.`,
          bodyUr: `${donor.donorName} (${donor.bloodGroup}، ${donor.area}) درخواست ${r.requestNumber} میں مدد کے لیے رضامند ہیں۔ رابطہ: ${contact}۔`,
          link: r.link,
        };
      }
      if (donor.response === "declined") {
        return {
          category,
          titleEn: "Donor responded declined",
          titleUr: "عطیہ دہندہ نے انکار کیا",
          bodyEn: `A potential match declined request ${r.requestNumber}.`,
          bodyUr: `ایک ممکنہ مماثلت نے درخواست ${r.requestNumber} سے انکار کیا۔`,
          link: r.link,
        };
      }
      return {
        category,
        titleEn: "Donor withdrew response",
        titleUr: "عطیہ دہندہ نے جواب واپس لیا",
        bodyEn: `A donor withdrew their willing response for request ${r.requestNumber}.`,
        bodyUr: `ایک عطیہ دہندہ نے درخواست ${r.requestNumber} سے رضامندی واپس لے لی۔`,
        link: r.link,
      };
    }

    case "bank_offer": {
      const offer = event.offer;
      const contact = offer.phone ? ` Contact: ${offer.phone}.` : "";
      const contactUr = offer.phone ? ` رابطہ: ${offer.phone}۔` : "";
      return {
        category,
        titleEn: "Blood bank offered units",
        titleUr: "بلڈ بینک نے یونٹ پیش کیے",
        bodyEn: `${offer.bankName} offered ${offer.units} unit(s) for request ${r.requestNumber} (${offer.reservedUnits} reserved).${contact}`,
        bodyUr: `${offer.bankName} نے درخواست ${r.requestNumber} کے لیے ${offer.units} یونٹ پیش کیے (${offer.reservedUnits} محفوظ)۔${contactUr}`,
        link: r.link,
      };
    }
  }
}

/**
 * Stable deduplication key for one event + recipient (FR-NOT-10).
 * `version` changes when the request (or response/offer) changes, so a genuine
 * update produces a new notice while a repeated trigger does not.
 */
export function dedupeKeyFor(
  event: RequestNotificationEvent,
  version: string,
  recipientUserId: string,
): string {
  const requestId = event.request.requestId;
  let base: string;
  switch (event.kind) {
    case "new_request":
      base = `request_broadcast:${requestId}`;
      break;
    case "donor_match":
      base = `request_match:${requestId}`;
      break;
    case "request_updated":
      base = `request_update:${requestId}:${version}`;
      break;
    case "request_closed":
      base = `request_close:${requestId}:${version}`;
      break;
    case "donor_response":
      base = `request_response:${requestId}:${version}`;
      break;
    case "bank_offer":
      base = `request_offer:${requestId}:${version}`;
      break;
  }
  return `${base}:${recipientUserId}`;
}

export const MAX_DELIVERY_ATTEMPTS = 3;
export const RETRY_WINDOW_MS = 5 * 60 * 1000;

export interface RetryInput {
  attempts: number;
  firstFailedAt: Date | string | null;
  now?: Date;
}

/**
 * FR-NOT-10: retry a failed SMS / WhatsApp message up to 3 times within
 * 5 minutes of the first failure, then rely on the in-platform notification.
 */
export function shouldRetryDelivery(input: RetryInput): boolean {
  if (!Number.isFinite(input.attempts) || input.attempts >= MAX_DELIVERY_ATTEMPTS) return false;
  if (!input.firstFailedAt) return false;
  const first = input.firstFailedAt instanceof Date ? input.firstFailedAt : new Date(input.firstFailedAt);
  if (Number.isNaN(first.getTime())) return false;
  const now = input.now ?? new Date();
  const elapsed = now.getTime() - first.getTime();
  return elapsed >= 0 && elapsed < RETRY_WINDOW_MS;
}
