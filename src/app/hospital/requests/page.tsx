import Link from "next/link";
import { listRequests } from "@/lib/queries/hospital";
import { Badge, Card, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime, relative } from "@/lib/format";

const FILTERS = ["", "Pending", "Partially Fulfilled", "Fulfilled", "Expired", "Cancelled"];

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const requests = await listRequests(status ?? null);

  return (
    <>
      <PageHeader
        title="Blood requests"
        subtitle="Quantity supplied is derived from the issue table, never stored twice. Requests past their needed-by date are marked Expired by expire_requests()."
        actions={<Link href="/hospital/requests/new" className="btn btn-primary">New request</Link>}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter || "all"}
            href={filter ? `/hospital/requests?status=${encodeURIComponent(filter)}` : "/hospital/requests"}
            className={`btn btn-sm ${status === filter || (!status && !filter) ? "btn-primary" : "btn-secondary"}`}
          >
            {filter || "All"}
          </Link>
        ))}
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>#</th>
                <th>Hospital</th>
                <th>Patient</th>
                <th>Needs</th>
                <th>Qty</th>
                <th>Issued</th>
                <th>Urgency</th>
                <th>Requested</th>
                <th>Needed by</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.request_id}>
                  <td>{request.request_id}</td>
                  <td>{request.hospital_name}</td>
                  <td>{request.patient_name}</td>
                  <td>
                    <Badge tone="neutral">{request.required_abo_rh}</Badge>{" "}
                    <span className="text-xs text-ink-500">{request.component_class}</span>
                  </td>
                  <td>{request.quantity}</td>
                  <td>{request.issued_units}</td>
                  <td><StatusBadge status={request.urgency} /></td>
                  <td className="text-xs">{fmtDateTime(request.request_date)}</td>
                  <td className={request.overdue ? "font-semibold text-brand-700" : ""}>
                    {request.needed_by ? fmtDateTime(request.needed_by) : "—"}
                    {request.needed_by ? <span className="block text-xs text-ink-500">{relative(request.needed_by)}</span> : null}
                  </td>
                  <td><StatusBadge status={request.status} /></td>
                  <td className="text-end">
                    <Link href={`/hospital/requests/${request.request_id}`} className="btn btn-secondary btn-sm">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
