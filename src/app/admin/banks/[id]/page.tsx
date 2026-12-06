import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, DetailRow, EmptyState, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { loadBankInventory } from "@/lib/admin/inventory-data";

/**
 * 15.3 - one verified blood bank's inventory, read-only.
 *
 * The administrator may see quantities and expiry information but has no
 * inventory write route (Module 8.5).
 */

const COMPONENT_KEY: Record<string, string> = {
  "Whole blood": "component.wholeBlood",
  "Red blood cells": "component.redCells",
  Platelets: "component.platelets",
  Plasma: "component.plasma",
};

const STATUS_KEY: Record<string, string> = {
  awaiting_testing: "inventory.status.awaiting",
  approved: "inventory.status.approved",
  rejected: "inventory.status.rejected",
};

const STATUS_TONE: Record<string, "pending" | "verified" | "rejected"> = {
  awaiting_testing: "pending",
  approved: "verified",
  rejected: "rejected",
};

export default async function AdminBankInventoryPage(props: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = createTranslator(locale);
  const { id } = await props.params;

  const bank = await loadBankInventory(id);
  if (!bank) notFound();

  return (
    <div>
      <PageHeader
        title={bank.name}
        subtitle={t("admin.inventory.bankSubtitle", { area: bank.area ?? "—" })}
        backLink={{ href: "/admin", label: t("admin.inventory.back") }}
      />

      <Card className="mb-4">
        <dl className="divide-y divide-ink-100 px-5 py-2">
          <DetailRow label={t("field.area")} value={bank.area ?? "—"} />
          <DetailRow label={t("field.address")} value={bank.address} />
          <DetailRow label={t("field.phone")} value={bank.phone} />
          <DetailRow label={t("admin.inventory.available")} value={bank.available} />
          <DetailRow label={t("admin.inventory.expiring")} value={bank.expiring} />
          <DetailRow
            label={t("admin.inventory.lastUpdated")}
            value={bank.lastUpdated ? formatDateTime(bank.lastUpdated, locale) : "—"}
          />
        </dl>
      </Card>

      <Card className="overflow-hidden">
        {bank.rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title={t("admin.inventory.bankEmpty")} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>{t("field.bloodGroup")}</th>
                  <th>{t("field.component")}</th>
                  <th>{t("admin.inventory.units")}</th>
                  <th>{t("admin.inventory.reserved")}</th>
                  <th>{t("admin.inventory.available")}</th>
                  <th>{t("field.status")}</th>
                  <th>{t("admin.inventory.expiry")}</th>
                </tr>
              </thead>
              <tbody>
                {bank.rows.map((row, index) => (
                  <tr key={`${row.bloodGroup}-${row.component}-${index}`}>
                    <td className="font-semibold">{t(`blood.${row.bloodGroup}`)}</td>
                    <td>{t(COMPONENT_KEY[row.component] ?? row.component)}</td>
                    <td>{row.units}</td>
                    <td>{row.reserved}</td>
                    <td className="font-semibold">{row.available}</td>
                    <td>
                      <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>
                        {t(STATUS_KEY[row.status] ?? row.status)}
                      </Badge>
                    </td>
                    <td>{formatDateTime(row.expiresAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-xs text-ink-500">
        {t("admin.inventory.readOnly")}{" "}
        <Link href="/admin" className="underline-offset-2 hover:underline">
          {t("admin.inventory.back")}
        </Link>
      </p>
    </div>
  );
}
