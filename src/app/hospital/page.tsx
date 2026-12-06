import Link from "next/link";
import { LinkButton, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";
import { requireVerifiedOrganization } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { listOwnRequests, sweepExpiredRequests } from "@/lib/requests/data";
import { componentLabel } from "@/lib/requests/display";

/**
 * H-01 - Hospital dashboard.
 *
 * Wireframe: the organization name with its verified badge, "Search blood" and
 * "New request", the active requests (#102, #101) and a notifications button.
 * Sprint 2: the active requests are the hospital's own Open and Partially Fulfilled
 * requests (newest need first), each linking to its H-05 detail, and "My requests"
 * opens the full list H-07 (navigation flow, sheet 12).
 */
export default async function HospitalDashboardPage() {
  const session = await requireVerifiedOrganization("/hospital");
  const locale = await getLocale();
  const t = createTranslator(locale);

  await sweepExpiredRequests();
  const { active } = await listOwnRequests(session.user.organization.id, "all");

  return (
    <div>
      <PageHeader
        title={session.user.organization.name}
        actions={<StatusBadge status="verified" label={t("status.verified")} />}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <LinkButton href="/hospital/search" block>
          {t("nav.hospital.search")}
        </LinkButton>
        <LinkButton href="/hospital/requests/new" block>
          {t("nav.hospital.newRequest")}
        </LinkButton>
      </div>

      <div className="mt-6">
        <SectionTitle>{t("hospital.dashboard.activeRequests")}</SectionTitle>
        {active.length === 0 ? (
          <p className="text-sm text-ink-500">{t("hospital.dashboard.noActive")}</p>
        ) : (
          <ul className="space-y-2">
            {active.slice(0, 5).map((request) => (
              <li key={request.id}>
                <Link href={`/hospital/requests/${request.id}`} className="list-row hover:bg-ink-50">
                  <span className="text-base font-semibold text-ink-900">
                    {request.requestNumber} · {t(`blood.${request.bloodGroup}`)}{" "}
                    {componentLabel(t, request.component)}
                  </span>
                  <span aria-hidden="true" className="rtl-flip text-ink-400">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          <LinkButton href="/hospital/requests" variant="secondary" size="sm">
            {t("hospital.dashboard.allRequests")}
          </LinkButton>
        </div>
      </div>

      <div className="mt-6">
        <LinkButton href="/notifications" variant="secondary">
          {t("nav.hospital.notifications")}
        </LinkButton>
      </div>
    </div>
  );
}
