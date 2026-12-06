import { formatDate, formatDateTime } from "@/lib/format";
import { formatDeliveryDate } from "@/lib/requests/display";
import { Badge, Card, EmptyState, PageHeader, VerifiedMark } from "@/components/ui";
import { OfferRequest, type OfferBatchOption } from "@/components/forms/offer-request";
import { requireVerifiedOrganization } from "@/lib/auth/guards";
import { listBroadcastRequests, type RequestUrgency } from "@/lib/bank-requests/data";
import { createTranslator } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/server";
import { COMPONENT_LABEL_KEY } from "@/lib/inventory/labels";
import {
  listReservableBatches,
  myActiveOffers,
  releaseOffersForClosedRequests,
} from "@/lib/offers/data";
import { sweepExpiredRequests } from "@/lib/requests/data";

/**
 * B-06 - Open requests + offer (11.1, 11.2, 11.5, 12.1-12.5).
 *
 * Every verified blood bank sees every Open and Partially Fulfilled request with
 * what it could offer, can filter the list, and can offer units (optionally
 * reserving them from one of its batches). The hospital sees those offers on H-05
 * through the `request_offers` table.
 */

const URGENCY_KEY: Record<RequestUrgency, string> = {
  Critical: "bank.req.urgency.critical",
  Urgent: "bank.req.urgency.urgent",
  Planned: "bank.req.urgency.planned",
};

const URGENCY_TONE: Record<RequestUrgency, "rejected" | "pending" | "neutral"> = {
  Critical: "rejected",
  Urgent: "pending",
  Planned: "neutral",
};

type FilterKey = "all" | "matching" | "urgent";

const FILTERS: { key: FilterKey; labelKey: string }[] = [
  { key: "all", labelKey: "bank.filter.all" },
  { key: "matching", labelKey: "bank.filter.matching" },
  { key: "urgent", labelKey: "bank.filter.urgent" },
];

export default async function BloodBankRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const session = await requireVerifiedOrganization("/bank/requests");
  const locale = await getLocale();
  const t = createTranslator(locale);
  const organizationId = session.user.organization.id;

  const requested = (await searchParams).filter;
  const filter: FilterKey =
    requested === "matching" || requested === "urgent" ? requested : "all";

  // 10.9 / 12.4: expire stale requests and release holds on closed ones.
  await sweepExpiredRequests();
  await releaseOffersForClosedRequests();

  const [requests, offers] = await Promise.all([
    listBroadcastRequests(organizationId),
    myActiveOffers(organizationId),
  ]);

  const filtered = requests.filter((request) => {
    if (filter === "matching") return request.matchUnits > 0;
    if (filter === "urgent") {
      return request.urgency === "Critical" || request.urgency === "Urgent";
    }
    return true;
  });

  // 12.3: the batches a bank could reserve from, loaded once per group/component.
  const pairs = new Map<string, { bloodGroup: string; component: string }>();
  for (const request of filtered) {
    if (!offers.has(request.id) && request.matchUnits > 0) {
      pairs.set(`${request.bloodGroup}|${request.component}`, {
        bloodGroup: request.bloodGroup,
        component: request.component,
      });
    }
  }

  const batchLists = new Map<string, OfferBatchOption[]>();
  await Promise.all(
    [...pairs.entries()].map(async ([key, pair]) => {
      const batches = await listReservableBatches(
        organizationId,
        pair.bloodGroup,
        pair.component,
      );
      batchLists.set(
        key,
        batches.map((batch) => ({
          id: batch.id,
          label: `#${batch.reference} · ${t("bank.req.units", { count: batch.available })} · ${formatDate(batch.expiresAt, locale)}`,
          available: batch.available,
        })),
      );
    }),
  );

  const offerLabels = {
    action: t("bank.offer.action"),
    units: t("bank.offer.units"),
    reserveHint: t("bank.offer.reserveHint"),
    batch: t("bank.offer.batch"),
    noBatch: t("bank.offer.noBatch"),
    reserveUnits: t("bank.offer.reserveUnits"),
    submit: t("bank.offer.submit"),
    working: t("bank.offer.working"),
    cancel: t("bank.offer.cancel"),
    withdraw: t("bank.offer.withdraw"),
    withdrawing: t("bank.offer.withdrawing"),
    errors: {
      "bank.offer.error.units": t("bank.offer.error.units"),
      "bank.offer.error.tooMany": t("bank.offer.error.tooMany"),
      "bank.offer.error.reserve": t("bank.offer.error.reserve"),
      "bank.offer.error.batch": t("bank.offer.error.batch"),
      "bank.offer.error.batchAvailable": t("bank.offer.error.batchAvailable"),
      "bank.offer.error.exists": t("bank.offer.error.exists"),
      "bank.offer.error.closed": t("bank.offer.error.closed"),
    },
    errorGeneric: t("bank.offer.error.generic"),
  };

  return (
    <div>
      <PageHeader title={t("nav.bank.openRequests")} subtitle={t("bank.req.subtitle")} />

      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t("bank.filter.label")}>
        {FILTERS.map((item) => {
          const active = item.key === filter;
          return (
            <a
              key={item.key}
              href={item.key === "all" ? "/bank/requests" : `/bank/requests?filter=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-touch items-center rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                active
                  ? "border-wasl-600 bg-wasl-50 text-wasl-800"
                  : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
              }`}
            >
              {t(item.labelKey)}
            </a>
          );
        })}
      </nav>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("bank.req.empty.title")}
          description={
            requests.length === 0
              ? t("bank.req.empty.description")
              : t("bank.req.emptyFilter")
          }
        />
      ) : (
        <ul className="space-y-3">
          {filtered.map((request) => {
            const offer = offers.get(request.id);
            const offerView = offer
              ? {
                  id: offer.id,
                  text:
                    offer.reservedUnits > 0
                      ? t("bank.offer.mineReserved", {
                          units: offer.units,
                          reserved: offer.reservedUnits,
                        })
                      : t("bank.offer.mine", { units: offer.units }),
                }
              : null;

            return (
              <li key={request.id}>
                <Card className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-900">
                        {request.requestNumber} · {t(`blood.${request.bloodGroup}`)} ·{" "}
                        {t(COMPONENT_LABEL_KEY[request.component])} ·{" "}
                        {t("bank.req.units", { count: request.units })}
                      </p>

                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-700">
                        {request.hospitalVerified ? (
                          <VerifiedMark label={request.hospitalName} status="verified" />
                        ) : (
                          <span className="font-medium">{request.hospitalName}</span>
                        )}
                        <span className="text-ink-500">{request.hospitalArea}</span>
                      </p>

                      <p className="mt-1 text-xs text-ink-500">
                        {t("bank.req.neededBy", {
                          time: formatDateTime(request.neededBy, locale),
                        })}
                      </p>

                      <p className="mt-1 text-xs text-ink-500">
                        {t("bank.req.delivery", {
                          date: formatDeliveryDate(request.deliveryDate, locale),
                        })}
                      </p>

                      <p
                        className={
                          request.matchUnits > 0
                            ? "mt-1 text-xs font-semibold text-ok-700"
                            : "mt-1 text-xs text-ink-500"
                        }
                      >
                        {request.matchUnits > 0
                          ? t("bank.req.matches", { units: request.matchUnits })
                          : t("bank.req.noMatch")}
                      </p>

                      {request.status === "partially_fulfilled" ? (
                        <p className="mt-0.5 text-xs font-medium text-warn-700">
                          {t("bank.req.partial", {
                            received: request.unitsReceived,
                            units: request.units,
                          })}
                        </p>
                      ) : null}
                    </div>

                    <Badge tone={URGENCY_TONE[request.urgency]}>
                      {t(URGENCY_KEY[request.urgency])}
                    </Badge>
                  </div>

                  <OfferRequest
                    requestId={request.id}
                    maxUnits={request.matchUnits}
                    batches={
                      batchLists.get(`${request.bloodGroup}|${request.component}`) ?? []
                    }
                    offer={offerView}
                    labels={offerLabels}
                  />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
