import Link from "next/link";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { listOpenFlags } from "@/lib/admin/flags-data";
import { flagEntityLabelKey } from "@/lib/admin/flags";
import { AdminFlagResolve } from "@/components/forms/admin-flag-resolve";

/**
 * A-05 - Flags queue (Module 16.3).
 *
 * Open reports raised by users against a campaign, request or organization.
 * Hide/cancel requires a reason and notifies the affected organization; dismiss
 * closes the report without changing the content.
 */
export default async function AdminFlagsPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = createTranslator(locale);
  const flags = await listOpenFlags();

  return (
    <div>
      <PageHeader title={t("admin.flags.title")} subtitle={t("admin.flags.subtitle")} />

      {flags.length === 0 ? (
        <Card className="p-5">
          <EmptyState title={t("admin.flags.empty")} />
        </Card>
      ) : (
        <ul className="space-y-3">
          {flags.map((flag) => (
            <li key={flag.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink-950">{flag.entity_label}</p>
                    <p className="text-xs text-ink-500">
                      {t(flagEntityLabelKey(flag.entity_type))} · {t("admin.flags.reportedBy", {
                        name: flag.reporter_name ?? t("admin.flags.unknownReporter"),
                      })}
                    </p>
                  </div>
                  <p className="text-xs text-ink-500">{formatDateTime(flag.created_at, locale)}</p>
                </div>
                <p className="mt-2 rounded-xl bg-wasl-50 px-3 py-2 text-sm text-ink-800">
                  <span className="font-semibold">{t("admin.flags.reason")}: </span>
                  {flag.reason}
                </p>
                <p className="mt-2 text-xs text-ink-500">
                  {flag.entity_type === "request" ? (
                    t("admin.flags.requestUnavailable")
                  ) : (
                    <Link
                      href={flag.entity_type === "campaign" ? "/admin/campaigns" : "/admin/verifications"}
                      className="text-wasl-700 underline-offset-2 hover:underline"
                    >
                      {t("admin.flags.openTarget")}
                    </Link>
                  )}
                </p>
                <AdminFlagResolve
                  flagId={flag.id}
                  labels={{
                    hide: t("admin.flags.hide"),
                    dismiss: t("action.dismiss"),
                    reasonPlaceholder: t("admin.flags.reasonPlaceholder"),
                    reasonRequired: t("admin.flags.reasonRequired"),
                    resolvedHidden: t("admin.flags.resolvedHidden"),
                    resolvedDismissed: t("admin.flags.resolvedDismissed"),
                    already: t("admin.flags.already"),
                    notHideable: t("admin.flags.notHideable"),
                    requestUnavailable: t("admin.flags.requestUnavailable"),
                    error: t("state.error"),
                    working: t("state.working"),
                  }}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
