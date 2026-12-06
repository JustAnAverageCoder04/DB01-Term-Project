import { notFound } from "next/navigation";
import { Alert, PageHeader } from "@/components/ui";
import { RequestCancel } from "@/components/forms/request-cancel";
import { RequestForm } from "@/components/forms/request-form";
import { requireRole, requireVerifiedOrganization } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { pickLabels } from "@/lib/i18n/labels";
import { getOwnRequest, sweepExpiredRequests } from "@/lib/requests/data";
import { STATUS_KEY } from "@/lib/requests/display";
import { REQUEST_FORM_LABELS } from "@/lib/requests/labels";
import { canEdit, isUuid, pktDate, pktTime, toDateTimeLocal } from "@/lib/requests/rules";

/**
 * H-06 - Edit / cancel request (Module 10: FR-REQ-08, FR-REQ-10, FR-REQ-03, 10.6, 10.7).
 *
 * Wireframe sheet "H-06": Quantity, Urgency, Needed by, Delivery date, Change reason (optional), "Save
 * changes" and "Back", then the red "Cancel this request" block with a required reason and "Cancel
 * request". Only Open and Partially Fulfilled requests can be changed; a closed request shows a notice
 * instead of the forms.
 */
export default async function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole(["hospital"], `/hospital/requests/${id}/edit`);
  const session = await requireVerifiedOrganization(`/hospital/requests/${id}/edit`);
  if (!isUuid(id)) notFound();

  await sweepExpiredRequests();
  const request = await getOwnRequest(session.user.organization.id, id);
  if (!request) notFound();

  const locale = await getLocale();
  const t = createTranslator(locale);
  const labels = pickLabels(t, REQUEST_FORM_LABELS);
  const now = new Date();

  return (
    <div>
      <PageHeader
        title={t("hospital.edit.heading", { number: request.requestNumber })}
        subtitle={t("hospital.edit.subtitle")}
        backLink={{ href: `/hospital/requests/${request.id}`, label: t("action.back") }}
      />

      {canEdit(request.status) ? (
        <div className="space-y-6">
          <RequestForm
            mode="edit"
            requestId={request.id}
            labels={labels}
            groups={[]}
            components={[]}
            banks={[]}
            minDate={pktDate(now)}
            minDateTime={`${pktDate(now)}T${pktTime(now)}`}
            initial={{
              units: String(request.units),
              urgency: request.urgency,
              neededBy: toDateTimeLocal(request.neededBy),
              deliveryDate: request.deliveryDate,
            }}
          />
          <RequestCancel requestId={request.id} labels={labels} />
        </div>
      ) : (
        <Alert tone="info">{t("hospital.edit.closed", { status: t(STATUS_KEY[request.status]) })}</Alert>
      )}
    </div>
  );
}
