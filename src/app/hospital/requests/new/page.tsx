import { PageHeader } from "@/components/ui";
import { RequestForm } from "@/components/forms/request-form";
import { requireRole, requireVerifiedOrganization } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { pickLabels } from "@/lib/i18n/labels";
import { COMPONENT_LABEL_KEY } from "@/lib/inventory/labels";
import { listCollectionBanks } from "@/lib/requests/data";
import { REQUEST_FORM_LABELS } from "@/lib/requests/labels";
import { BLOOD_COMPONENTS, BLOOD_GROUPS, pktDate, pktTime } from "@/lib/requests/rules";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * H-03 - Create blood request (Module 10: FR-REQ-01, FR-REQ-10, UC-04).
 *
 * Wireframe order: Blood group, Component, Units, urgency buttons (Critical / Urgent / Planned), Needed
 * by, Delivery date (Sprint 2 amendment), Contact person, Contact phone, Collection blood bank
 * (optional), the "no patient names" note, Submit and Cancel. H-02's "create a blood request" link carries
 * the searched group and component, which pre-fill the first two fields.
 */
export default async function NewRequestPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(["hospital"], "/hospital/requests/new");
  await requireVerifiedOrganization("/hospital/requests/new");

  const locale = await getLocale();
  const t = createTranslator(locale);
  const params = await searchParams;
  const banks = await listCollectionBanks();

  const pick = (value: string | string[] | undefined, allowed: readonly string[]) => {
    const first = Array.isArray(value) ? value[0] : value;
    return typeof first === "string" && allowed.includes(first) ? first : "";
  };

  const now = new Date();

  return (
    <div>
      <PageHeader title={t("hospital.req.title")} subtitle={t("hospital.req.subtitle")} />
      <RequestForm
        labels={pickLabels(t, REQUEST_FORM_LABELS)}
        groups={BLOOD_GROUPS.map((group) => ({ value: group, label: t(`blood.${group}`) }))}
        components={BLOOD_COMPONENTS.map((component) => ({
          value: component,
          label: t(COMPONENT_LABEL_KEY[component]),
        }))}
        banks={banks.map((bank) => ({
          value: bank.id,
          label: `${bank.name}${bank.area ? ` · ${bank.area}` : ""}`,
        }))}
        minDate={pktDate(now)}
        minDateTime={`${pktDate(now)}T${pktTime(now)}`}
        initial={{
          bloodGroup: pick(params.bloodGroup, BLOOD_GROUPS),
          component: pick(params.component, BLOOD_COMPONENTS),
        }}
      />
    </div>
  );
}
