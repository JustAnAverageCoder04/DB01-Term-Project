import Link from "next/link";
import { Badge, Card, EmptyState, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { requireRole, requireVerifiedOrganization } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { listOwnRequests, sweepExpiredRequests, type HospitalRequest } from "@/lib/requests/data";
import {
  componentLabel,
  formatDeliveryDate,
  formatNeededBy,
  STATUS_KEY,
  STATUS_TONE,
  URGENCY_KEY,
  URGENCY_TONE,
} from "@/lib/requests/display";
import { normalizeFilter, REQUEST_FILTERS } from "@/lib/requests/rules";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * H-07 - My requests (Module 10: FR-REQ-09, 10.8, 10.10).
 *
 * Not drawn as a screen; defined in the hospital navigation flow (sheet 12): the hospital's request list
 * with the status filter pills. Open and Partially Fulfilled requests are the active list; Fulfilled,
 * Cancelled and Expired requests move to the history below and stay there. The pills are plain links
 * (`?status=open`), so a filtered list can be bookmarked and works without JavaScript.
 */
export default async function HospitalRequestsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole(["hospital"], "/hospital/requests");
  const session = await requireVerifiedOrganization("/hospital/requests");

  const locale = await getLocale();
  const t = createTranslator(locale);
  const params = await searchParams;
  const filter = normalizeFilter(params.status);

  await sweepExpiredRequests();
  const { active, history, total } = await listOwnRequests(session.user.organization.id, filter);

  const pillKey = (value: (typeof REQUEST_FILTERS)[number]) =>
    value === "all"
      ? "hospital.reqStatus.all"
      : value === "partially_fulfilled"
        ? "hospital.reqStatus.partial"
        : `hospital.reqStatus.${value}`;

  return (
    <div>
      <PageHeader
        title={t("nav.hospital.requests")}
        subtitle={t("hospital.requests.subtitle")}
        actions={
          <LinkButton href="/hospital/requests/new" size="sm">
            {t("nav.hospital.newRequest")}
          </LinkButton>
        }
      />

      <nav aria-label={t("hospital.requests.filterLabel")} className="flex flex-wrap gap-2">
        {REQUEST_FILTERS.map((value) => (
          <LinkButton
            key={value}
            href={value === "all" ? "/hospital/requests" : `/hospital/requests?status=${value}`}
            size="sm"
            variant={filter === value ? "primary" : "secondary"}
            aria-current={filter === value ? "page" : undefined}
          >
            {t(pillKey(value))}
          </LinkButton>
        ))}
      </nav>

      {total === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("hospital.requests.emptyAll")}
            action={<LinkButton href="/hospital/requests/new">{t("nav.hospital.newRequest")}</LinkButton>}
          />
        </div>
      ) : (
        <>
          {filter === "all" || filter === "open" || filter === "partially_fulfilled" ? (
            <section className="mt-6" aria-labelledby="active-heading">
              <SectionTitle>
                <span id="active-heading">{t("hospital.requests.active")}</span>
              </SectionTitle>
              <RequestList requests={active} empty={t("hospital.requests.emptyActive")} locale={locale} t={t} />
            </section>
          ) : null}
          {filter === "all" || filter === "fulfilled" || filter === "cancelled" || filter === "expired" ? (
            <section className="mt-6" aria-labelledby="history-heading">
              <SectionTitle>
                <span id="history-heading">{t("hospital.requests.history")}</span>
              </SectionTitle>
              <RequestList requests={history} empty={t("hospital.requests.emptyHistory")} locale={locale} t={t} />
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function RequestList({
  requests,
  empty,
  locale,
  t,
}: {
  requests: HospitalRequest[];
  empty: string;
  locale: "en" | "ur";
  t: ReturnType<typeof createTranslator>;
}) {
  if (requests.length === 0) return <p className="text-sm text-ink-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {requests.map((request) => (
        <li key={request.id}>
          <Link href={`/hospital/requests/${request.id}`} className="block">
            <Card className="card-pad space-y-2 hover:bg-ink-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-base font-semibold text-ink-900">
                  {t("hospital.requests.rowTitle", {
                    number: request.requestNumber,
                    group: t(`blood.${request.bloodGroup}`),
                    component: componentLabel(t, request.component),
                    units: request.units,
                  })}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={URGENCY_TONE[request.urgency]}>{t(URGENCY_KEY[request.urgency])}</Badge>
                  <Badge tone={STATUS_TONE[request.status]}>{t(STATUS_KEY[request.status])}</Badge>
                </span>
              </div>
              <p className="text-sm text-ink-500">
                {t("hospital.requests.rowMeta", {
                  when: formatNeededBy(request.neededBy, locale),
                  date: formatDeliveryDate(request.deliveryDate, locale),
                })}
              </p>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
