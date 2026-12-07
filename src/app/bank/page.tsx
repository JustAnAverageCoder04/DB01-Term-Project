import Link from "next/link";
import { donorAlerts } from "@/lib/queries/donors";
import {
  expiringUnits,
  inventorySummary,
  listFacilities,
  openRequests,
} from "@/lib/queries/bank";
import { Badge, Card, CardHeader, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDate, relative } from "@/lib/format";

export default async function BankPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { ok, error } = await searchParams;
  const [summary, expiring, alerts, requests, facilities] = await Promise.all([
    inventorySummary(),
    expiringUnits(6),
    donorAlerts(),
    openRequests(),
    listFacilities(),
  ]);

  const count = (status: string) => summary.find((row) => row.status === status)?.units ?? 0;
  const total = summary.reduce((sum, row) => sum + row.units, 0);

  return (
    <>
      <PageHeader
        title="Blood bank"
        subtitle="Inventory, screening and issuing for each facility. The counts below come from v_unit_overview, which computes the effective status (including the 72-hour rule)."
        actions={<Link href="/bank/donations/new" className="btn btn-primary">Record donation</Link>}
      />

      {ok ? (
        <div className="mb-4 rounded-xl border border-ok-200 bg-ok-50 px-4 py-3 text-sm text-ok-900">{ok}</div>
      ) : null}
      {error ? (
        <div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">{error}</div>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <SummaryCard label="Total" value={total} />
        <SummaryCard label="Ready for issue" value={count("Ready_for_Issue")} tone="ok" />
        <SummaryCard label="In testing" value={count("Needs_Testing") + count("Needs_Retesting")} tone="warn" />
        <SummaryCard label="Quarantined" value={count("Quarantined")} tone="danger" />
        <SummaryCard label="Issued / discarded" value={count("Issued") + count("Discarded")} />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/bank/inventory" className="btn btn-secondary btn-sm">Full inventory</Link>
        <Link href="/bank/requests" className="btn btn-secondary btn-sm">Open requests</Link>
        <Link href="/lab" className="btn btn-secondary btn-sm">Laboratory worklist</Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Expiring within 7 days"
            description="v_expiring_units — expired units are excluded because they are discarded automatically."
          />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Group</th>
                  <th>Component</th>
                  <th>Facility</th>
                  <th>Expires</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {expiring.map((unit) => (
                  <tr key={unit.unit_id}>
                    <td>
                      <Link href={`/bank/units/${unit.unit_id}`} className="font-mono text-xs text-brand-700 hover:underline">
                        {unit.unit_label}
                      </Link>
                    </td>
                    <td>{unit.abo_rh}</td>
                    <td>{unit.component_class}</td>
                    <td>{unit.facility_name}</td>
                    <td className={unit.days_to_expiry < 0 ? "font-semibold text-brand-700" : ""}>
                      {unit.days_to_expiry} d
                    </td>
                    <td><StatusBadge status={unit.effective_status} /></td>
                  </tr>
                ))}
                {expiring.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-sm text-ink-500">Nothing expires this week.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Donors to notify"
            description="v_donor_alerts (BR21): eligible donors whose group matches an open Emergency or Urgent request."
          />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Group</th>
                  <th>Request</th>
                  <th>Needed</th>
                  <th>Urgency</th>
                </tr>
              </thead>
              <tbody>
                {alerts.slice(0, 8).map((alert) => (
                  <tr key={`${alert.donor_id}-${alert.request_id}`}>
                    <td>{alert.donor_name}</td>
                    <td>{alert.abo_rh}</td>
                    <td>{alert.hospital_name}</td>
                    <td>{relative(alert.needed_by)}</td>
                    <td><StatusBadge status={alert.urgency} /></td>
                  </tr>
                ))}
                {alerts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-sm text-ink-500">No open urgent requests.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Requests waiting for stock" description="Ordered by urgency, then deadline (BR14)." />
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>#</th>
                <th>Hospital</th>
                <th>Patient</th>
                <th>Needs</th>
                <th>Remaining</th>
                <th>Urgency</th>
                <th>Needed by</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {requests.slice(0, 8).map((request) => (
                <tr key={request.request_id}>
                  <td>{request.request_id}</td>
                  <td>{request.hospital_name}</td>
                  <td>{request.patient_name}</td>
                  <td>
                    <Badge tone="neutral">{request.required_abo_rh}</Badge>{" "}
                    <span className="text-xs text-ink-500">{request.component_class}</span>
                  </td>
                  <td>{request.remaining_units} / {request.quantity}</td>
                  <td><StatusBadge status={request.urgency} /></td>
                  <td>{request.needed_by ? relative(request.needed_by) : "—"}</td>
                  <td><StatusBadge status={request.status} /></td>
                  <td className="text-end">
                    <Link href={`/hospital/requests/${request.request_id}`} className="text-sm text-brand-700 hover:underline">
                      Issue
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-3 text-xs text-ink-500">
        {facilities.length} facilities · data as of {fmtDate(new Date())}
      </p>
    </>
  );
}

function SummaryCard({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "ok" | "warn" | "danger" }) {
  const colour =
    tone === "ok" ? "text-ok-700" : tone === "warn" ? "text-warn-700" : tone === "danger" ? "text-brand-700" : "text-ink-950";
  return (
    <div className="card card-pad">
      <p className="eyebrow">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${colour}`}>{value}</p>
    </div>
  );
}
