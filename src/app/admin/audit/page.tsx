import Link from "next/link";
import { Button, Card, EmptyState, PageHeader, SelectInput, TextInput } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import {
  auditActionKey,
  auditPageHref,
  humanizeAuditAction,
  normalizeAuditFilter,
} from "@/lib/admin/audit";
import { listAuditActions, listAuditEntries } from "@/lib/admin/audit-data";

/**
 * A-06 - Audit log viewer (Module 16.4 / FR-ADM-05).
 *
 * Time, user, action and details, filterable by action, role, free text and a
 * PKT date range. The data is written by all modules; this page only reads it.
 */

const ROLES = ["admin", "hospital", "blood_bank", "donation_org", "donor"] as const;

function detailValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export default async function AdminAuditPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = createTranslator(locale);
  const filter = normalizeAuditFilter(await props.searchParams);

  const [{ rows, total }, actions] = await Promise.all([
    listAuditEntries(filter),
    listAuditActions(),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / filter.pageSize));

  return (
    <div>
      <PageHeader title={t("admin.audit.title")} subtitle={t("admin.audit.subtitle")} />

      <form method="get" action="/admin/audit" className="mb-4 flex flex-wrap items-end gap-2">
        <label className="flex min-w-[12rem] flex-1 flex-col gap-1">
          <span className="label">{t("admin.audit.search")}</span>
          <TextInput name="q" type="search" defaultValue={filter.q} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">{t("admin.audit.action")}</span>
          <SelectInput name="action" defaultValue={filter.action}>
            <option value="">{t("admin.audit.allActions")}</option>
            {actions.map((action) => {
              const key = auditActionKey(action);
              const translated = t(key);
              return (
                <option key={action} value={action}>
                  {translated === key ? humanizeAuditAction(action) : translated}
                </option>
              );
            })}
          </SelectInput>
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">{t("admin.audit.role")}</span>
          <SelectInput name="role" defaultValue={filter.role}>
            <option value="">{t("admin.audit.allRoles")}</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`role.${role}`)}
              </option>
            ))}
          </SelectInput>
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">{t("admin.audit.from")}</span>
          <TextInput name="from" type="date" defaultValue={filter.from} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">{t("admin.audit.to")}</span>
          <TextInput name="to" type="date" defaultValue={filter.to} />
        </label>
        <Button type="submit" variant="secondary">
          {t("action.search")}
        </Button>
      </form>

      <p className="mb-2 text-sm text-ink-500">{t("admin.audit.count", { count: total })}</p>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title={t("admin.audit.empty")} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t("admin.audit.time")}</th>
                  <th>{t("admin.audit.user")}</th>
                  <th>{t("admin.audit.action")}</th>
                  <th>{t("admin.audit.details")}</th>
                  <th>{t("admin.audit.ip")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const labelKey = auditActionKey(row.action);
                  const translated = t(labelKey);
                  const actionLabel = translated === labelKey ? humanizeAuditAction(row.action) : translated;
                  const details = Object.entries(row.details ?? {});
                  return (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap">{formatDateTime(row.created_at, locale)}</td>
                      <td>
                        <span className="font-medium text-ink-900">{row.actor_name ?? "—"}</span>
                        {row.actor_role ? (
                          <span className="block text-xs text-ink-500">{t(`role.${row.actor_role}`)}</span>
                        ) : null}
                      </td>
                      <td>{actionLabel}</td>
                      <td>
                        {details.length === 0 ? (
                          "—"
                        ) : (
                          <dl className="space-y-0.5 text-xs">
                            {details.map(([key, value]) => (
                              <div key={key} className="flex gap-2">
                                <dt className="shrink-0 text-ink-500">{key}:</dt>
                                <dd className="min-w-0 break-words text-ink-800">{detailValue(value)}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        {row.entity_type ? (
                          <span className="mt-1 block text-xs text-ink-400">
                            {row.entity_type}: {row.entity_id ?? "—"}
                          </span>
                        ) : null}
                      </td>
                      <td className="text-xs text-ink-500">{row.ip_address ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {totalPages > 1 ? (
        <nav className="mt-3 flex items-center justify-between text-sm" aria-label={t("admin.audit.pagination")}>
          {filter.page > 1 ? (
            <Link href={auditPageHref(filter, filter.page - 1)} className="font-medium text-wasl-700 hover:underline">
              ← {t("admin.audit.previous")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-ink-500">
            {t("admin.audit.pageOf", { page: filter.page, total: totalPages })}
          </span>
          {filter.page < totalPages ? (
            <Link href={auditPageHref(filter, filter.page + 1)} className="font-medium text-wasl-700 hover:underline">
              {t("admin.audit.next")} →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
