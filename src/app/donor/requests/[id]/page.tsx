import { notFound } from "next/navigation";
import { DonorResponse } from "@/components/forms/donor-response";
import { Alert, Badge, Card, PageHeader, VerifiedMark } from "@/components/ui";
import { requireRole } from "@/lib/auth/guards";
import { getDonorByUserId } from "@/lib/donor/data";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { pickLabels } from "@/lib/i18n/labels";
import { getDonorRequest } from "@/lib/matching/data";
import { DONOR_RESPONSE_LABELS } from "@/lib/matching/labels";
import { componentLabel, formatDeliveryDate, formatNeededBy, URGENCY_KEY, URGENCY_TONE } from "@/lib/requests/display";
import { isUuid } from "@/lib/requests/rules";

/**
 * D-02 - Request detail + respond (Module 13: FR-DON-11, FR-DON-12, FR-NOT-01, 13.7-13.9).
 *
 * Wireframe: "Request #...", the "O- red cells · 2 units · Hospital X by 6pm" line, the eligibility
 * notice and the "I'm willing" / "Decline" buttons. A Willing donor also gets "Withdraw". The hospital's
 * contact person and phone are never shown to a donor, and the donor's own details reach the hospital
 * only after Willing. The notice appears on every state of this screen, including a closed request.
 */
export default async function DonorRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireRole(["donor"], `/donor/requests/${id}`);
  if (!isUuid(id)) notFound();
  const donor = await getDonorByUserId(session.user.id);
  if (!donor) notFound();
  const view = await getDonorRequest(donor, id);
  if (!view) notFound();

  const locale = await getLocale();
  const t = createTranslator(locale);
  const summary = t("donor.request.summary", {
    group: t(`blood.${view.bloodGroup}`),
    component: componentLabel(t, view.component),
    units: view.units,
    hospital: view.hospitalName,
    when: formatNeededBy(view.neededBy, locale),
  });

  return (
    <div>
      <PageHeader
        title={t("donor.request.title", { number: view.requestNumber })}
        subtitle={summary}
        backLink={{ href: "/donor", label: t("donor.request.back") }}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={URGENCY_TONE[view.urgency]}>{t(URGENCY_KEY[view.urgency])}</Badge>
        {view.hospitalVerified ? <VerifiedMark label={t("donor.home.verified")} status="verified" /> : null}
      </div>

      <Card className="card-pad space-y-1">
        <p className="text-sm text-ink-700" dir="auto">
          {t("donor.request.hospital", { hospital: view.hospitalName, area: view.hospitalArea })}
        </p>
        {view.distanceKm !== null ? (
          <p className="text-sm text-ink-600">
            {t("donor.request.distance", { distance: Math.round(view.distanceKm) })}
          </p>
        ) : null}
        <p className="text-sm text-ink-600">
          {t("donor.request.delivery", { date: formatDeliveryDate(view.deliveryDate, locale) })}
        </p>
      </Card>

      <div className="mt-4 rounded-2xl border border-dashed border-ink-300 bg-white px-4 py-5 text-sm leading-6 text-ink-700">
        {t("notice.eligibility")}
      </div>

      {view.response ? (
        <div className="mt-4">
          <Alert tone="info">{t(`donor.request.status.${view.response}`)}</Alert>
        </div>
      ) : null}
      {!view.open ? (
        <div className="mt-4">
          <Alert tone="warning">{t("donor.request.closed")}</Alert>
        </div>
      ) : null}

      <DonorResponse
        requestId={view.id}
        current={view.response}
        open={view.open}
        labels={pickLabels(t, DONOR_RESPONSE_LABELS)}
      />
      <p className="mt-3 text-xs text-ink-500">{t("donor.request.privacy")}</p>
    </div>
  );
}
