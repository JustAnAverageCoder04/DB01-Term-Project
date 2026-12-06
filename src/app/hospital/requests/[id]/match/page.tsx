import { notFound } from "next/navigation";
import { Alert, Card, LinkButton, PageHeader, SectionTitle, VerifiedMark } from "@/components/ui";
import { requireRole, requireVerifiedOrganization } from "@/lib/auth/guards";
import { formatDate, relativeTimeParts } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import {
  countNotifiedDonors,
  findMatchingBanks,
  getOwnRequest,
  sweepExpiredRequests,
} from "@/lib/requests/data";
import {
  componentLabel,
  formatDeliveryDate,
  formatNeededBy,
  STATUS_KEY,
  URGENCY_KEY,
} from "@/lib/requests/display";
import { isUuid } from "@/lib/requests/rules";

/**
 * H-04 - Request posted: confirmation and matching blood banks (Module 10: FR-REQ-06, FR-INV-07).
 *
 * Wireframe: "Request #102", the matching blood banks with their verified marks, the muted potential
 * matches line and "View request". Sprint 2 adds the request summary (with the delivery date), the
 * available units, area, phone and earliest expiry of each bank, and "Back to my requests".
 */
export default async function RequestMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole(["hospital"], `/hospital/requests/${id}/match`);
  const session = await requireVerifiedOrganization(`/hospital/requests/${id}/match`);
  if (!isUuid(id)) notFound();

  await sweepExpiredRequests();
  const request = await getOwnRequest(session.user.organization.id, id);
  if (!request) notFound();

  const locale = await getLocale();
  const t = createTranslator(locale);
  const [banks, notified] = await Promise.all([findMatchingBanks(request), countNotifiedDonors(id)]);
  const now = new Date();

  const posted = relativeTimeParts(request.createdAt, now);
  const postedText =
    posted.unit === "now"
      ? t("time.now").toLowerCase()
      : posted.unit === "minutes"
        ? t("time.minutesAgo", { count: posted.count })
        : posted.unit === "hours"
          ? t("time.hoursAgo", { count: posted.count })
          : t("time.daysAgo", { count: posted.count });

  return (
    <div>
      <PageHeader title={t("hospital.match.title")} subtitle={t("hospital.match.subtitle")} />

      <div className="mb-5">
        <h2 className="text-2xl font-bold text-ink-900">
          {t("hospital.match.heading", { number: request.requestNumber })}
        </h2>
        <p className="mt-1 text-sm text-ink-500">
          {t("hospital.match.statusLine", {
            status: t(STATUS_KEY[request.status]),
            urgency: t(URGENCY_KEY[request.urgency]),
            when: postedText,
          })}
        </p>
      </div>

      <Card className="card-pad space-y-1">
        <h3 className="text-base font-semibold text-ink-900">{t("hospital.match.summary")}</h3>
        <p className="text-sm text-ink-600">
          {t("hospital.match.summaryLine", {
            group: t(`blood.${request.bloodGroup}`),
            component: componentLabel(t, request.component),
            units: request.units,
            when: formatNeededBy(request.neededBy, locale),
          })}
        </p>
        <p className="text-sm text-ink-600">
          {t("hospital.match.delivery", { date: formatDeliveryDate(request.deliveryDate, locale) })}
        </p>
        <p className="text-sm text-ink-600" dir="auto">
          {t("hospital.match.contact", { person: request.contactPerson, phone: request.contactPhone })}
        </p>
        <p className="text-sm text-ink-600">
          {request.collectionBankName
            ? t("hospital.match.collection", {
                bank: `${request.collectionBankName}${request.collectionBankVerified ? ` (${t("status.verified")})` : ""}`,
              })
            : t("hospital.match.noCollection")}
        </p>
      </Card>

      <div className="mt-6">
        <SectionTitle>{t("hospital.match.banksTitle")}</SectionTitle>
        {banks.length === 0 ? (
          <Alert tone="info" title={t("hospital.match.noBanks")}>
            {t("hospital.match.noBanksHint")}
          </Alert>
        ) : (
          <ul className="space-y-2">
            {banks.map((bank) => {
              const updated = relativeTimeParts(bank.lastUpdatedAt, now);
              const updatedText = !bank.lastUpdatedAt
                ? "—"
                : updated.unit === "now"
                  ? t("time.now")
                  : updated.unit === "minutes"
                    ? t("time.minutesAgo", { count: updated.count })
                    : updated.unit === "hours"
                      ? t("time.hoursAgo", { count: updated.count })
                      : t("time.daysAgo", { count: updated.count });
              return (
                <li key={bank.organizationId}>
                  <Card className="card-pad space-y-1">
                    <VerifiedMark label={bank.name} status={bank.verificationStatus} />
                    <p className="text-sm text-ink-600">
                      {t("hospital.match.bankLine", {
                        count: bank.availableUnits,
                        area: bank.area,
                        phone: bank.phone,
                      })}
                    </p>
                    <p className="text-sm text-ink-500">
                      {t("hospital.match.bankExpiry", {
                        date: formatDate(bank.earliestExpiry, locale),
                        when: updatedText,
                      })}
                    </p>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-4 text-sm text-ink-600" data-testid="potential-matches">
        {request.urgency === "Planned"
          ? t("hospital.match.plannedNoDonors")
          : t("hospital.match.potential", { count: notified })}
      </p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <LinkButton href={`/hospital/requests/${request.id}`}>{t("hospital.match.viewRequest")}</LinkButton>
        <LinkButton href="/hospital/requests" variant="secondary">
          {t("hospital.match.backToList")}
        </LinkButton>
      </div>
    </div>
  );
}
