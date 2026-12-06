import type { Locale } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { COMPONENT_LABEL_KEY } from "@/lib/inventory/labels";
import type { BloodComponent } from "@/lib/validation";
import type { FieldChange, RequestStatus, RequestUrgency } from "./rules";

/** Shared display helpers for the hospital request screens (pure, no database). */

export const STATUS_KEY: Record<RequestStatus, string> = {
  open: "hospital.reqStatus.open",
  partially_fulfilled: "hospital.reqStatus.partial",
  fulfilled: "hospital.reqStatus.fulfilled",
  cancelled: "hospital.reqStatus.cancelled",
  expired: "hospital.reqStatus.expired",
};

export const STATUS_TONE: Record<RequestStatus, "neutral" | "verified" | "pending" | "rejected" | "suspended"> = {
  open: "neutral",
  partially_fulfilled: "pending",
  fulfilled: "verified",
  cancelled: "suspended",
  expired: "rejected",
};

export const URGENCY_KEY: Record<RequestUrgency, string> = {
  Critical: "hospital.req.critical",
  Urgent: "hospital.req.urgent",
  Planned: "hospital.req.planned",
};

export const URGENCY_TONE: Record<RequestUrgency, "neutral" | "verified" | "pending" | "rejected" | "suspended"> = {
  Critical: "rejected",
  Urgent: "pending",
  Planned: "neutral",
};

/** The translated component name for a stored component ("Red blood cells" -> "Red blood cells"/Urdu). */
export function componentLabel(t: Translator, component: string): string {
  const key = COMPONENT_LABEL_KEY[component as BloodComponent];
  return key ? t(key) : component;
}

/** "19 Dec 2026" for a stored YYYY-MM-DD delivery date (a calendar date, shown as written in Karachi). */
export function formatDeliveryDate(date: string, locale: Locale): string {
  return formatDate(new Date(`${date}T00:00:00+05:00`), locale);
}

/** "20 Dec 2026, 10:00" in Karachi time. */
export function formatNeededBy(instant: string, locale: Locale): string {
  return formatDateTime(instant, locale);
}

/** One line for a history entry's change: "Units: 4 -> 3". */
export function describeChange(change: FieldChange, t: Translator, locale: Locale): string {
  switch (change.field) {
    case "units":
      return t("hospital.detail.changeUnits", { from: change.from, to: change.to });
    case "urgency":
      return t("hospital.detail.changeUrgency", {
        from: t(URGENCY_KEY[change.from as RequestUrgency] ?? "hospital.req.planned"),
        to: t(URGENCY_KEY[change.to as RequestUrgency] ?? "hospital.req.planned"),
      });
    case "neededBy":
      return t("hospital.detail.changeNeededBy", {
        from: formatNeededBy(String(change.from), locale),
        to: formatNeededBy(String(change.to), locale),
      });
    case "deliveryDate":
      return t("hospital.detail.changeDeliveryDate", {
        from: formatDeliveryDate(String(change.from), locale),
        to: formatDeliveryDate(String(change.to), locale),
      });
  }
}
