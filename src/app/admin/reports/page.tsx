import Link from "next/link";
import { Alert, Button, Card, EmptyState, PageHeader, TextInput } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { isReportTab, resolveReportRange } from "@/lib/admin/reports";
import {
  loadDonationReport,
  loadInventoryReport,
  loadRequestReport,
} from "@/lib/admin/reports-data";

/**
 * A-07 - Reports (Module 16.1 / 16.2).
 *
 * Aggregate-only reports: requests, donation activity and inventory. The request
 * tab shows a clear empty state until Member 5's Module 10 request table lands;
 * it never creates or guesses that schema.
 */

const STATUS_KEY: Record<string, string> = {
  awaiting_testing: "inventory.status.awaiting",
  approved: "inventory.status.approved",
  rejected: "inventory.status.rejected",
  draft: "admin.campaignReview.statusDraft",
  pending_approval: "admin.campaignReview.statusPendingApproval",
  approved_campaign: "admin.campaignReview.statusApproved",
  cancelled: "admin.campaignReview.statusCancelled",
  completed: "admin.campaignReview.statusCompleted",
};

function statusLabel(
  t: (key: string, values?: Record<string, string | number>) => string,
  value: string,
): string {
  const key = STATUS_KEY[value];
  if (key) return t(key);
  return value.replaceAll("_", " ");
}

function CountTable({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { label: string; count: number }[];
  empty: string;
}) {
  return (
    <Card className="overflow-hidden">
      <h3 className="border-b border-ink-100 px-4 py-3 text-sm font-bold text-ink-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-sm text-ink-500">{empty}</p>
      ) : (
        <table className="table-base">
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td className="text-end font-semibold">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="card-pad">
      <p className="text-sm font-semibold text-ink-700">{label}</p>
      <p className="mt-1 text-3xl font-black text-ink-950">{value}</p>
    </Card>
  );
}

export default async function AdminReportsPage(props: {
  searchParams: Promise<{ from?: string; to?: string; tab?: string }>;
}) {
  await requireAdmin();
  const locale = await getLocale();
  const t = createTranslator(locale);
  const params = await props.searchParams;

  const fallback = resolveReportRange(undefined, undefined);
  const range = resolveReportRange(params.from, params.to) ?? fallback;
  if (!range) throw new Error("report_range_unavailable");
  const tab = isReportTab(params.tab) ? params.tab : "requests";

  const requestReport = tab === "requests" ? await loadRequestReport(range) : null;
  const donationReport = tab === "donations" ? await loadDonationReport(range) : null;
  const inventoryReport = tab === "inventory" ? await loadInventoryReport() : null;

  const tabHref = (value: string) => {
    const search = new URLSearchParams({ tab: value, from: range.from, to: range.to });
    return `/admin/reports?${search.toString()}`;
  };

  return (
    <div>
      <PageHeader title={t("admin.reports.title")} subtitle={t("admin.reports.subtitle")} />

      <Card className="mb-4 card-pad">
        <form method="get" action="/admin/reports" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={tab} />
          <label className="flex flex-col gap-1">
            <span className="label">{t("admin.reports.from")}</span>
            <TextInput type="date" name="from" defaultValue={range.from} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">{t("admin.reports.to")}</span>
            <TextInput type="date" name="to" defaultValue={range.to} />
          </label>
          <Button type="submit" variant="secondary">{t("admin.reports.apply")}</Button>
          <span className="text-xs text-ink-500">
            {t("admin.reports.range", { from: range.from, to: range.to })}
          </span>
        </form>
      </Card>

      <div className="mb-4 flex flex-wrap gap-1 rounded-full border border-ink-200 bg-white p-1">
        {(["requests", "donations", "inventory"] as const).map((value) => (
          <Link
            key={value}
            href={tabHref(value)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              tab === value ? "bg-wasl-600 text-white" : "text-ink-600 hover:bg-ink-100"
            }`}
          >
            {value === "requests"
              ? t("admin.reports.tabRequests")
              : value === "donations"
                ? t("admin.reports.tabDonations")
                : t("admin.reports.tabInventory")}
          </Link>
        ))}
      </div>

      {tab === "requests" ? (
        requestReport ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label={t("admin.reports.created")} value={requestReport.created} />
              <Stat label={t("admin.reports.fulfilled")} value={requestReport.fulfilled} />
              <Stat
                label={t("admin.reports.avgHours")}
                value={requestReport.averageHoursToFulfilled === null ? "—" : requestReport.averageHoursToFulfilled}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <CountTable
                title={t("admin.reports.byStatus")}
                rows={requestReport.byStatus.map((row) => ({ ...row, label: statusLabel(t, row.label) }))}
                empty={t("admin.reports.none")}
              />
              <CountTable
                title={t("admin.reports.byUrgency")}
                rows={requestReport.byUrgency}
                empty={t("admin.reports.none")}
              />
              <CountTable
                title={t("admin.reports.byHospital")}
                rows={requestReport.byHospital}
                empty={t("admin.reports.none")}
              />
            </div>
          </div>
        ) : (
          <Card className="p-5">
            <EmptyState title={t("admin.reports.requestsUnavailable")} />
          </Card>
        )
      ) : null}

      {tab === "donations" && donationReport ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t("admin.reports.donors")} value={donationReport.donorsTotal} />
            <Stat label={t("admin.reports.donations")} value={donationReport.donations} />
            <Stat label={t("admin.reports.interests")} value={donationReport.interests} />
            <Stat
              label={t("admin.reports.responses")}
              value={donationReport.responses === null ? "—" : donationReport.responses}
            />
          </div>
          {donationReport.responses === null ? (
            <Alert tone="info">{t("admin.reports.responsesUnavailable")}</Alert>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-2">
            <CountTable
              title={t("admin.reports.byGroup")}
              rows={donationReport.donorsByGroup}
              empty={t("admin.reports.none")}
            />
            <CountTable
              title={t("admin.reports.campaignsByStatus")}
              rows={donationReport.campaignsByStatus.map((row) => ({
                ...row,
                label: statusLabel(t, row.label),
              }))}
              empty={t("admin.reports.none")}
            />
          </div>
        </div>
      ) : null}

      {tab === "inventory" && inventoryReport ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t("admin.reports.batches")} value={inventoryReport.batches} />
            <Stat label={t("admin.reports.units")} value={inventoryReport.units} />
            <Stat label={t("admin.reports.expiringUnits")} value={inventoryReport.expiringUnits} />
            <Stat label={t("admin.reports.lowStock")} value={inventoryReport.lowStockRows} />
          </div>
          <CountTable
            title={t("admin.reports.byBatchStatus")}
            rows={inventoryReport.byStatus.map((row) => ({
              ...row,
              label: statusLabel(t, row.label),
            }))}
            empty={t("admin.reports.none")}
          />
        </div>
      ) : null}

      <div className="mt-4 rounded-2xl border border-dashed border-ink-300 bg-white px-4 py-5 text-sm leading-6 text-ink-700">
        {t("admin.reports.privacy")}
      </div>
    </div>
  );
}
