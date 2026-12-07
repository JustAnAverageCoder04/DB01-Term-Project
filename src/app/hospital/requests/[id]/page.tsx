import Link from "next/link";
import { notFound } from "next/navigation";
import { createSampleAction, issueAction } from "@/lib/actions";
import { requestIssues, getRequest, requestSamples } from "@/lib/queries/hospital";
import { unitsForRequest } from "@/lib/queries/bank";
import { Badge, Card, CardHeader, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime, relative } from "@/lib/format";

export default async function RequestDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const requestId = Number((await params).id);
  if (!Number.isFinite(requestId)) notFound();

  const { ok, error } = await searchParams;
  const request = await getRequest(requestId);
  if (!request) notFound();

  const [samples, issues, units] = await Promise.all([
    requestSamples(requestId),
    requestIssues(requestId),
    unitsForRequest(requestId),
  ]);

  const open = request.status === "Pending" || request.status === "Partially Fulfilled";
  const validSamples = samples.filter((sample) => sample.still_valid);

  return (
    <>
      <PageHeader
        title={`Request #${request.request_id}`}
        subtitle={`${request.hospital_name} · ${request.patient_name} (${request.mrn}) · needs ${request.required_abo_rh} ${request.component_class}`}
        actions={<Link href="/hospital/requests" className="btn btn-secondary">All requests</Link>}
      />

      {ok ? (
        <div className="mb-4 rounded-xl border border-ok-200 bg-ok-50 px-4 py-3 text-sm text-ok-900">{ok}</div>
      ) : null}
      {error ? (
        <div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
          <span className="font-semibold">Refused by the database: </span>
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Request" />
          <dl className="divide-y divide-ink-100 px-5 pb-4">
            <Row label="Status"><StatusBadge status={request.status} /></Row>
            <Row label="Urgency"><StatusBadge status={request.urgency} /></Row>
            <Row label="Quantity">{request.quantity}</Row>
            <Row label="Issued">{request.issued_units}</Row>
            <Row label="Remaining">{request.remaining_units}</Row>
            <Row label="Requested">{fmtDateTime(request.request_date)}</Row>
            <Row label="Needed by">
              <span className={request.overdue ? "font-semibold text-brand-700" : ""}>
                {request.needed_by ? fmtDateTime(request.needed_by) : "—"}
              </span>
            </Row>
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Crossmatch samples"
            description="Each sample is valid for 72 hours after collection (BR17). An issue needs a valid sample."
            action={
              <form action={createSampleAction}>
                <input type="hidden" name="request_id" value={request.request_id} />
                <button className="btn btn-secondary btn-sm">Take sample</button>
              </form>
            }
          />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Sample</th>
                  <th>Collected</th>
                  <th>Status</th>
                  <th>Valid</th>
                </tr>
              </thead>
              <tbody>
                {samples.map((sample) => (
                  <tr key={sample.sample_id}>
                    <td>{sample.sample_id}</td>
                    <td className="text-xs">{fmtDateTime(sample.collected_at)}</td>
                    <td><StatusBadge status={sample.testing_status} /></td>
                    <td>{sample.still_valid ? <Badge tone="ok">yes</Badge> : <Badge tone="danger">expired</Badge>}</td>
                  </tr>
                ))}
                {samples.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-sm text-ink-500">
                      No sample yet — take one before issuing.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {open ? (
        <Card className="mt-4">
          <CardHeader
            title="Compatible units in stock"
            description="Only units that are issuable, of the requested group and component (BR16). Issuing runs every check in trg_issue_check."
          />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Facility</th>
                  <th>Expires</th>
                  <th>Days</th>
                  <th>Sample</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.unit_id}>
                    <td className="font-mono text-xs">{unit.unit_label}</td>
                    <td>{unit.facility_name}</td>
                    <td>{fmtDateTime(unit.expiration_date_time)}</td>
                    <td>{unit.days_to_expiry}</td>
                    <td colSpan={2}>
                      <form action={issueAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="request_id" value={request.request_id} />
                        <input type="hidden" name="unit_id" value={unit.unit_id} />
                        <select name="sample_id" className="input py-2 text-sm" required disabled={validSamples.length === 0}>
                          {validSamples.map((sample) => (
                            <option key={sample.sample_id} value={sample.sample_id}>
                              Sample {sample.sample_id}
                            </option>
                          ))}
                        </select>
                        <button className="btn btn-primary btn-sm" disabled={validSamples.length === 0}>
                          Issue unit
                        </button>
                        {validSamples.length === 0 ? (
                          <span className="text-xs text-brand-700">take a sample first</span>
                        ) : null}
                      </form>
                    </td>
                  </tr>
                ))}
                {units.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-ink-500">
                      No issuable unit matches {request.required_abo_rh} {request.component_class} right now.
                      <Link href="/hospital" className="ms-1 text-brand-700 hover:underline">
                        Search the central inventory
                      </Link>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50 px-4 py-3 text-sm text-ink-700">
          This request is {request.status.toLowerCase()} and can no longer receive units.
        </div>
      )}

      <Card className="mt-4">
        <CardHeader title="Units issued" description="issue rows, joined to the unit and the staff member who issued it." />
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Group</th>
                <th>Component</th>
                <th>Crossmatch</th>
                <th>Issued by</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => (
                <tr key={issue.issue_id}>
                  <td className="font-mono text-xs">{issue.unit_label}</td>
                  <td>{issue.abo_rh}</td>
                  <td>{issue.component_class}</td>
                  <td><StatusBadge status={issue.crossmatch_result} /></td>
                  <td>{issue.issued_by_name}</td>
                  <td className="text-xs">
                    {fmtDateTime(issue.issue_timestamp)} · {relative(issue.issue_timestamp)}
                  </td>
                </tr>
              ))}
              {issues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-sm text-ink-500">Nothing issued yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="text-sm font-medium text-ink-900">{children}</dd>
    </div>
  );
}
