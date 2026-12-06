import { notFound } from "next/navigation";
import { Alert, Badge, Card, LinkButton, PageHeader, SectionTitle, VerifiedMark } from "@/components/ui";
import { DonorOutcome } from "@/components/forms/donor-outcome";
import { FlagButton } from "@/components/forms/flag-button";
import { RequestActions } from "@/components/forms/request-actions";
import { requireRole, requireVerifiedOrganization } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { pickLabels } from "@/lib/i18n/labels";
import {
  getOwnRequest,
  loadBankOffers,
  loadHistory,
  loadWillingDonors,
  sweepExpiredRequests,
} from "@/lib/requests/data";
import {
  componentLabel,
  describeChange,
  formatDeliveryDate,
  formatNeededBy,
  STATUS_KEY,
  STATUS_TONE,
  URGENCY_KEY,
  URGENCY_TONE,
} from "@/lib/requests/display";
import { REQUEST_ACTION_LABELS } from "@/lib/requests/labels";
import { canEdit, isActiveStatus, isUuid, type FieldChange } from "@/lib/requests/rules";

/**
 * H-05 - Request detail (Module 10: FR-REQ-03, FR-REQ-05, FR-REQ-08, FR-REQ-10, 10.5, 10.11).
 *
 * Wireframe: the request title with group and component, the status line, "Request information" (needed
 * by, delivery date, contact person, collection bank), "Bank offers", "Willing donors" with the outcome
 * buttons, and the status actions "Mark partially fulfilled", "Mark fulfilled" and "Cancel request".
 * The status history, "Edit request" and the "Report" control are added by the SRS (FR-REQ-05, FR-REQ-08)
 * and the administrator oversight module (A-05). Only the owning hospital can open a request; another
 * hospital's request is a 404.
 */
export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole(["hospital"], `/hospital/requests/${id}`);
  const session = await requireVerifiedOrganization(`/hospital/requests/${id}`);
  if (!isUuid(id)) notFound();

  await sweepExpiredRequests();
  const request = await getOwnRequest(session.user.organization.id, id);
  if (!request) notFound();

  const locale = await getLocale();
  const t = createTranslator(locale);
  const [history, offers, donors] = await Promise.all([
    loadHistory(id),
    loadBankOffers(id),
    loadWillingDonors(id),
  ]);
  const active = isActiveStatus(request.status);
  const actionLabels = pickLabels(t, REQUEST_ACTION_LABELS);

  return (
    <div>
      <PageHeader
        title={t("hospital.detail.heading", {
          number: request.requestNumber,
          group: t(`blood.${request.bloodGroup}`),
          component: componentLabel(t, request.component),
          units: request.units,
        })}
        subtitle={t("hospital.detail.subtitle")}
        backLink={{ href: "/hospital/requests", label: t("hospital.detail.backToList") }}
        actions={
          canEdit(request.status) ? (
            <LinkButton href={`/hospital/requests/${request.id}/edit`} variant="secondary" size="sm">
              {t("hospital.detail.editRequest")}
            </LinkButton>
          ) : null
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[request.status]}>{t(STATUS_KEY[request.status])}</Badge>
        <Badge tone={URGENCY_TONE[request.urgency]}>{t(URGENCY_KEY[request.urgency])}</Badge>
        {request.unitsReceived > 0 ? (
          <span className="text-sm text-ink-500">
            {t("hospital.detail.receivedLine", { received: request.unitsReceived, units: request.units })}
          </span>
        ) : null}
      </div>

      {!active ? (
        <div className="mb-4">
          <Alert tone="info">{t("hospital.detail.closedNote")}</Alert>
        </div>
      ) : null}

      <Card className="card-pad space-y-1">
        <h2 className="text-base font-semibold text-ink-900">{t("hospital.detail.info")}</h2>
        <p className="text-sm text-ink-600">
          {t("hospital.detail.neededByLine", {
            when: formatNeededBy(request.neededBy, locale),
            date: formatDeliveryDate(request.deliveryDate, locale),
          })}
        </p>
        <p className="text-sm text-ink-600" dir="auto">
          {t("hospital.detail.contactLine", { person: request.contactPerson, phone: request.contactPhone })}
        </p>
        <p className="text-sm text-ink-600">
          {request.collectionBankName
            ? t("hospital.detail.collectionLine", {
                bank: `${request.collectionBankName}${request.collectionBankVerified ? ` (${t("status.verified")})` : ""}`,
              })
            : t("hospital.detail.noCollection")}
        </p>
        {request.status === "cancelled" && request.cancelReason ? (
          <p className="text-sm text-ink-600" dir="auto">
            {t("hospital.detail.cancelReasonLine", { reason: request.cancelReason })}
          </p>
        ) : null}
      </Card>

      <Card className="card-pad mt-4 space-y-2">
        <h2 className="text-base font-semibold text-ink-900">{t("hospital.detail.bankOffers")}</h2>
        {offers.length === 0 ? (
          <p className="text-sm text-ink-500">{t("hospital.detail.noOffers")}</p>
        ) : (
          <ul className="space-y-2">
            {offers.map((offer) => (
              <li key={offer.id} className="space-y-0.5">
                <VerifiedMark
                  label={offer.bankName}
                  status={offer.bankVerified ? "verified" : "pending"}
                />
                <p className="text-sm text-ink-600">
                  {t("hospital.detail.offerLine", {
                    bank: offer.bankName,
                    units: offer.units,
                    reserved: offer.reservedUnits,
                    time: formatDateTime(offer.createdAt, locale),
                  })}
                </p>
                {offer.bankPhone ? (
                  <p className="text-sm text-ink-500" dir="ltr">
                    {offer.bankPhone}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="card-pad mt-4 space-y-3">
        <h2 className="text-base font-semibold text-ink-900">{t("hospital.detail.willingDonors")}</h2>
        {donors.length === 0 ? (
          <p className="text-sm text-ink-500">{t("hospital.detail.noDonors")}</p>
        ) : (
          <ul className="space-y-4">
            {donors.map((donor) => (
              <li key={donor.donorId} className="space-y-2">
                <p className="text-sm font-semibold text-ink-900" dir="auto">
                  {t("hospital.detail.donorLine", {
                    name: donor.name,
                    group: donor.bloodGroup ? t(`blood.${donor.bloodGroup}`) : "—",
                    area: donor.area ?? "—",
                    phone: donor.phone ?? "—",
                    time: formatDateTime(donor.respondedAt, locale),
                  })}
                </p>
                <DonorOutcome
                  requestId={request.id}
                  donorId={donor.donorId}
                  current={donor.outcome}
                  labels={actionLabels}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {active ? (
        <div className="mt-6">
          <SectionTitle>{t("hospital.detail.statusActions")}</SectionTitle>
          <RequestActions
            requestId={request.id}
            units={request.units}
            unitsReceived={request.unitsReceived}
            labels={actionLabels}
          />
        </div>
      ) : null}

      <div className="mt-6">
        <SectionTitle>{t("hospital.detail.history")}</SectionTitle>
        <ol className="space-y-2" data-testid="request-history">
          {history.map((entry) => {
            const changes = Array.isArray((entry.details as { changes?: FieldChange[] }).changes)
              ? ((entry.details as { changes: FieldChange[] }).changes as FieldChange[])
              : [];
            const received = (entry.details as { unitsReceived?: number }).unitsReceived;
            const total = (entry.details as { units?: number }).units;
            const automatic = Boolean((entry.details as { automatic?: boolean }).automatic);
            return (
              <li key={entry.id} className="list-row flex-col items-start gap-1">
                <p className="text-sm font-semibold text-ink-900">
                  {entry.event === "created"
                    ? t("hospital.detail.historyCreated")
                    : entry.event === "edited"
                      ? t("hospital.detail.historyEdited")
                      : t("hospital.detail.historyStatus", {
                          from: entry.fromStatus ? t(STATUS_KEY[entry.fromStatus]) : "—",
                          to: entry.toStatus ? t(STATUS_KEY[entry.toStatus]) : "—",
                        })}
                </p>
                {changes.map((change) => (
                  <p key={change.field} className="text-sm text-ink-600">
                    {describeChange(change, t, locale)}
                  </p>
                ))}
                {entry.event === "status_changed" && received !== undefined && total !== undefined ? (
                  <p className="text-sm text-ink-600">
                    {t("hospital.detail.historyReceived", { received, units: total })}
                  </p>
                ) : null}
                {entry.reason && entry.reason !== "needed_by_passed" ? (
                  <p className="text-sm text-ink-600" dir="auto">
                    {t("hospital.detail.changeReason", { reason: entry.reason })}
                  </p>
                ) : null}
                {entry.reason === "needed_by_passed" ? (
                  <p className="text-sm text-ink-600">{t("hospital.detail.historyNeededBy")}</p>
                ) : null}
                <p className="text-xs text-ink-500">
                  {formatDateTime(entry.createdAt, locale)} ·{" "}
                  {automatic
                    ? t("hospital.detail.historyAuto")
                    : entry.actorName
                      ? t("hospital.detail.historyBy", { name: entry.actorName })
                      : ""}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {active ? (
        <div className="mt-6">
          <FlagButton
            entityType="request"
            entityId={request.id}
            labels={{
              report: t("admin.flags.report"),
              title: t("admin.flags.reportTitle"),
              hint: t("admin.flags.reportHint"),
              placeholder: t("admin.flags.reportPlaceholder"),
              submit: t("admin.flags.reportSubmit"),
              cancel: t("action.cancel"),
              success: t("admin.flags.reportSuccess"),
              error: t("admin.flags.reportError"),
              already: t("admin.flags.reportAlready"),
              unavailable: t("admin.flags.requestUnavailable"),
              notVisible: t("admin.flags.reportNotVisible"),
              notFound: t("admin.flags.reportNotFound"),
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
