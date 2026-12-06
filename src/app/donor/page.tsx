import Link from "next/link";
import { DonorAvailability } from "@/components/forms/donor-availability";
import { LinkButton, PageHeader, VerifiedMark } from "@/components/ui";
import { requireRole } from "@/lib/auth/guards";
import { getDonorByUserId } from "@/lib/donor/data";
import { formatNeededBy, formatDeliveryDate } from "@/lib/requests/display";
import { URGENCY_KEY } from "@/lib/requests/display";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { pickLabels } from "@/lib/i18n/labels";
import { listRelevantRequests } from "@/lib/matching/data";
import { DONOR_AVAILABILITY_LABELS } from "@/lib/matching/labels";

/**
 * D-01 - Donor home (Module 13: FR-DON-13, 13.6, 13.10).
 *
 * Wireframe: "Home", the "Available" checkbox, the matching requests with group, urgency, hospital and
 * distance, the Campaigns button and the Profile / History links. The list shows every Open request that
 * is compatible and within the matching distance, whether or not the donor was notified, each with the
 * hospital's verification mark. Potential matches only: eligibility is decided by medical staff.
 */
export default async function DonorHomePage() {
  const session = await requireRole(["donor"], "/donor");
  const locale = await getLocale();
  const t = createTranslator(locale);
  const donor = await getDonorByUserId(session.user.id);
  const requests = donor ? await listRelevantRequests(donor) : [];

  return (
    <div>
      <PageHeader title={t("nav.donor.home")} />

      <DonorAvailability
        initial={donor?.availability === "available"}
        labels={pickLabels(t, DONOR_AVAILABILITY_LABELS)}
      />

      <h2 className="mt-5 text-sm font-semibold text-ink-700">{t("donor.home.requests")}</h2>
      {requests.length === 0 ? (
        <p className="mt-2 text-sm text-ink-600">{t("donor.home.none")}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {requests.map((request) => {
            const urgency = t(URGENCY_KEY[request.urgency]);
            const hospital = request.hospitalName;
            const label =
              request.distanceKm === null
                ? t("donor.home.rowFar", { group: t(`blood.${request.bloodGroup}`), urgency, hospital })
                : t("donor.home.row", {
                    group: t(`blood.${request.bloodGroup}`),
                    urgency,
                    hospital,
                    distance: Math.round(request.distanceKm),
                  });
            return (
              <li key={request.id}>
                <Link href={`/donor/requests/${request.id}`} className="list-row hover:bg-ink-50">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink-900" dir="auto">
                      {label}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                      {request.hospitalVerified ? (
                        <VerifiedMark label={t("donor.home.verified")} status="verified" />
                      ) : null}
                      <span>{t("donor.home.neededBy", { when: formatNeededBy(request.neededBy, locale) })}</span>
                      <span>{t("donor.home.delivery", { date: formatDeliveryDate(request.deliveryDate, locale) })}</span>
                      {request.response ? <span>{t(`donor.home.answered.${request.response}`)}</span> : null}
                    </span>
                  </span>
                  <span aria-hidden="true" className="rtl-flip shrink-0 text-ink-400">
                    →
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-500">{t("notice.eligibility")}</p>

      <div className="mt-4">
        <LinkButton href="/donor/campaigns">{t("nav.donor.campaigns")}</LinkButton>
      </div>

      <div className="mt-4 flex flex-wrap gap-4">
        <Link
          href="/donor/profile"
          className="text-sm font-semibold text-wasl-700 underline-offset-4 hover:underline"
        >
          {t("nav.donor.profile")}
        </Link>
        <Link
          href="/donor/history"
          className="text-sm font-semibold text-wasl-700 underline-offset-4 hover:underline"
        >
          {t("nav.donor.history")}
        </Link>
      </div>
    </div>
  );
}
