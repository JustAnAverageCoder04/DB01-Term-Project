import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { formatDateTime, waitingTimeParts } from "@/lib/format";
import { loadConsolidatedInventory, loadOversight } from "@/lib/admin/inventory-data";

/**
 * A-01 - Inventory dashboard (all banks), Module 15.
 *
 * Consolidated approved/unexpired/unreserved stock of every verified blood bank,
 * grouped by blood group + component, with expiring and low-stock indicators and
 * a read-only bank drill-down (15.3). The oversight block is 16.6 / FR-ADM-09.
 */

const COMPONENT_KEY: Record<string, string> = {
  "Whole blood": "component.wholeBlood",
  "Red blood cells": "component.redCells",
  Platelets: "component.platelets",
  Plasma: "component.plasma",
};

function waiting(
  t: (key: string, values?: Record<string, string | number>) => string,
  oldest: string | null,
): string {
  if (!oldest) return t("admin.inventory.none");
  const parts = waitingTimeParts(oldest);
  return parts.days > 0
    ? t("admin.inventory.waitingDays", { days: parts.days })
    : t("admin.inventory.waitingHours", { hours: Math.max(1, parts.hours) });
}

export default async function AdminInventoryPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = createTranslator(locale);

  const [inventory, oversight] = await Promise.all([
    loadConsolidatedInventory(),
    loadOversight(),
  ]);

  const oversightItems = [
    {
      key: "registrations",
      href: "/admin/verifications",
      label: t("admin.inventory.oversightRegistrations"),
      count: oversight.registrations.count,
      oldest: oversight.registrations.oldest,
    },
    {
      key: "campaigns",
      href: "/admin/campaigns",
      label: t("admin.inventory.oversightCampaigns"),
      count: oversight.campaigns.count,
      oldest: oversight.campaigns.oldest,
    },
    {
      key: "flags",
      href: "/admin/flags",
      label: t("admin.inventory.oversightFlags"),
      count: oversight.flags.count,
      oldest: oversight.flags.oldest,
    },
  ];

  return (
    <div>
      <PageHeader
        title={t("admin.inventory.title")}
        subtitle={t("admin.inventory.subtitle")}
      />

      <section aria-labelledby="oversight-title" className="mb-6">
        <h2 id="oversight-title" className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-600">
          {t("admin.inventory.oversight")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {oversightItems.map((item) => (
            <Link key={item.key} href={item.href} className="card card-pad transition-colors hover:bg-ink-50">
              <p className="text-sm font-semibold text-ink-700">{item.label}</p>
              <p className="mt-1 text-3xl font-black text-ink-950">{item.count}</p>
              <p className="mt-1 text-xs text-ink-500">
                {t("admin.inventory.oldest", { waiting: waiting(t, item.oldest) })}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-600">
        {t("admin.inventory.consolidated")}
      </h2>
      <Card className="overflow-hidden">
        {inventory.totals.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={t("admin.inventory.empty")}
              description={t("admin.inventory.emptyHint")}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t("field.bloodGroup")}</th>
                  <th>{t("field.component")}</th>
                  <th>{t("admin.inventory.available")}</th>
                  <th>{t("admin.inventory.expiring")}</th>
                  <th>{t("admin.inventory.banks")}</th>
                  <th>{t("admin.inventory.lastUpdated")}</th>
                  <th>{t("field.status")}</th>
                </tr>
              </thead>
              <tbody>
                {inventory.totals.map((row) => (
                  <tr key={`${row.bloodGroup}-${row.component}`}>
                    <td className="font-semibold">{t(`blood.${row.bloodGroup}`)}</td>
                    <td>{t(COMPONENT_KEY[row.component] ?? row.component)}</td>
                    <td className="font-semibold">{row.available}</td>
                    <td>{row.expiring}</td>
                    <td>
                      <details>
                        <summary className="cursor-pointer text-sm font-medium text-wasl-700">
                          {t("admin.inventory.bankCount", { count: row.banks.length })}
                        </summary>
                        <ul className="mt-1 space-y-1">
                          {row.banks.map((bank) => (
                            <li key={bank.id}>
                              <Link
                                href={`/admin/banks/${bank.id}`}
                                className="text-sm text-wasl-700 underline-offset-2 hover:underline"
                              >
                                {bank.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </td>
                    <td>{row.lastUpdated ? formatDateTime(row.lastUpdated, locale) : "—"}</td>
                    <td>
                      <span className="flex flex-wrap gap-1">
                        {row.lowStock ? (
                          <Badge tone="suspended">{t("admin.inventory.lowStock")}</Badge>
                        ) : null}
                        {row.expiring > 0 ? (
                          <Badge tone="pending">{t("admin.inventory.expiringBadge")}</Badge>
                        ) : null}
                        {!row.lowStock && row.expiring === 0 ? (
                          <Badge tone="verified">{t("admin.inventory.ok")}</Badge>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-2 text-xs text-ink-500">
        {t("admin.inventory.thresholdNote", { count: inventory.lowStockThreshold })}
      </p>

      <h2 className="mb-2 mt-6 text-sm font-bold uppercase tracking-wide text-ink-600">
        {t("admin.inventory.bankTable")}
      </h2>
      <Card className="overflow-hidden">
        {inventory.banks.length === 0 ? (
          <div className="p-5">
            <EmptyState title={t("admin.inventory.empty")} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t("admin.inventory.bank")}</th>
                  <th>{t("admin.inventory.available")}</th>
                  <th>{t("admin.inventory.expiring")}</th>
                  <th>{t("admin.inventory.lastUpdated")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {inventory.banks.map((bank) => (
                  <tr key={bank.id}>
                    <td className="font-semibold text-ink-900">{bank.name}</td>
                    <td>{bank.available}</td>
                    <td>{bank.expiring}</td>
                    <td>{bank.lastUpdated ? formatDateTime(bank.lastUpdated, locale) : "—"}</td>
                    <td>
                      <Link
                        href={`/admin/banks/${bank.id}`}
                        className="text-sm font-medium text-wasl-700 underline-offset-2 hover:underline"
                      >
                        {t("action.view")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-sm text-ink-500">{t("admin.inventory.drilldown")}</p>
    </div>
  );
}
