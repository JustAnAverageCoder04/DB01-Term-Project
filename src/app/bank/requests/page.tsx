import Link from "next/link";
import { openRequests } from "@/lib/queries/bank";
import { Badge, Card, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime, relative } from "@/lib/format";

export default async function BankRequestsPage() {
  const requests = await openRequests();

  return (
    <>
      <PageHeader
        title="Open requests"
        subtitle="Every request still waiting for stock, ordered by urgency and then deadline (BR14). Open one to issue a compatible unit against it."
        actions={<Link href="/bank" className="btn btn-secondary">Dashboard</Link>}
      />

      <Card>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>#</th>
                <th>Hospital</th>
                <th>Patient</th>
                <th>Group</th>
                <th>Component</th>
                <th>Quantity</th>
                <th>Issued</th>
                <th>Remaining</th>
                <th>Urgency</th>
                <th>Needed by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.request_id}>
                  <td>{request.request_id}</td>
                  <td>{request.hospital_name}</td>
                  <td>{request.patient_name}</td>
                  <td><Badge tone="neutral">{request.required_abo_rh}</Badge></td>
                  <td>{request.component_class}</td>
                  <td>{request.quantity}</td>
                  <td>{request.issued_units}</td>
                  <td>{request.remaining_units}</td>
                  <td><StatusBadge status={request.urgency} /></td>
                  <td>
                    <span className={request.overdue ? "font-semibold text-brand-700" : ""}>
                      {request.needed_by ? fmtDateTime(request.needed_by) : "—"}
                    </span>
                    {request.needed_by ? (
                      <span className="block text-xs text-ink-500">{relative(request.needed_by)}</span>
                    ) : null}
                  </td>
                  <td className="text-end">
                    <Link href={`/hospital/requests/${request.request_id}`} className="btn btn-secondary btn-sm">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
              {requests.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-sm text-ink-500">
                    No open requests. The queue is empty.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
