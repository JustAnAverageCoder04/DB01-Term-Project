import Link from "next/link";
import { notFound } from "next/navigation";
import {
  discardAction,
  markReadyAction,
  quarantineAction,
  transferAction,
} from "@/lib/actions";
import { getUnit, listFacilities, unitHistory, unitTests } from "@/lib/queries/bank";
import { Badge, Card, CardHeader, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime, relative } from "@/lib/format";

export default async function UnitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const unitId = Number((await params).id);
  if (!Number.isFinite(unitId)) notFound();

  const { ok, error } = await searchParams;
  const unit = await getUnit(unitId);
  if (!unit) notFound();

  const [history, tests, facilities] = await Promise.all([
    unitHistory(unitId),
    unitTests(unitId),
    listFacilities(),
  ]);

  const terminal = unit.current_status === "Issued" || unit.current_status === "Discarded";
  const canRelease =
    (unit.current_status === "Needs_Testing" || unit.current_status === "Needs_Retesting") &&
    unit.days_to_expiry >= 0;
  const canDiscard = unit.current_status === "Quarantined";

  return (
    <>
      <PageHeader
        title={`Unit ${unit.unit_label}`}
        subtitle={`${unit.abo_rh} ${unit.component_class} · ${unit.volume_ml} ml · ${unit.facility_name}`}
        actions={
          <Link href="/bank/inventory" className="btn btn-secondary">
            Back to inventory
          </Link>
        }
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
          <CardHeader title="Unit" description="v_unit_overview" />
          <dl className="divide-y divide-ink-100 px-5 pb-4">
            <Row label="Status"><StatusBadge status={unit.effective_status} /></Row>
            <Row label="Stored status">{unit.current_status.replace(/_/g, " ")}</Row>
            <Row label="DIN"><span className="font-mono text-xs">{unit.din}</span></Row>
            <Row label="Donor">{unit.donor_name}</Row>
            <Row label="Collected">{fmtDateTime(unit.collection_date_time)}</Row>
            <Row label="Last tested">{fmtDateTime(unit.last_tested_at)}</Row>
            <Row label="Expires">
              <span className={unit.days_to_expiry < 0 ? "font-semibold text-brand-700" : ""}>
                {fmtDateTime(unit.expiration_date_time)}
              </span>
            </Row>
            <Row label="Storage">{unit.storage_location}</Row>
            {unit.discard_reason ? <Row label="Discard reason">{unit.discard_reason}</Row> : null}
          </dl>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Screening tests" description="A unit can only be released when the full panel is complete (BR4)." />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Result</th>
                    <th>Status</th>
                    <th>Technician</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {tests.map((test) => (
                    <tr key={test.test_id}>
                      <td>{test.test_type}</td>
                      <td>{test.result_value}</td>
                      <td><StatusBadge status={test.test_status} /></td>
                      <td>{test.technician}</td>
                      <td className="text-xs">{fmtDateTime(test.test_timestamp)}</td>
                    </tr>
                  ))}
                  {tests.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-sm text-ink-500">
                        No test recorded yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title="Actions" description="Each button calls a stored procedure; the trigger writes the audit row." />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {canRelease ? (
                <form action={markReadyAction} className="rounded-xl border border-ink-200 p-4">
                  <input type="hidden" name="unit_id" value={unit.unit_id} />
                  <p className="text-sm font-semibold">Release for issue</p>
                  <p className="mb-3 mt-0.5 text-xs text-ink-500">
                    mark_ready() checks every required test and the expiry.
                  </p>
                  <button className="btn btn-primary btn-sm">Mark ready</button>
                </form>
              ) : null}

              {!terminal ? (
                <form action={quarantineAction} className="rounded-xl border border-ink-200 p-4">
                  <input type="hidden" name="unit_id" value={unit.unit_id} />
                  <p className="text-sm font-semibold">Quarantine</p>
                  <p className="mb-2 mt-0.5 text-xs text-ink-500">BR12 — a reason is stored in the audit trail.</p>
                  <input name="reason" className="input mb-2" placeholder="e.g. damaged bag" />
                  <button className="btn btn-secondary btn-sm">Quarantine</button>
                </form>
              ) : null}

              {canDiscard ? (
                <form action={discardAction} className="rounded-xl border border-ink-200 p-4">
                  <input type="hidden" name="unit_id" value={unit.unit_id} />
                  <p className="text-sm font-semibold">Discard</p>
                  <p className="mb-2 mt-0.5 text-xs text-ink-500">
                    Only from Quarantined (BR12), and the reason is mandatory.
                  </p>
                  <input name="reason" className="input mb-2" placeholder="e.g. haemolysis confirmed" />
                  <button className="btn btn-danger btn-sm">Discard</button>
                </form>
              ) : null}

              {!terminal ? (
                <form action={transferAction} className="rounded-xl border border-ink-200 p-4">
                  <input type="hidden" name="unit_id" value={unit.unit_id} />
                  <p className="text-sm font-semibold">Transfer</p>
                  <p className="mb-2 mt-0.5 text-xs text-ink-500">BR20 — recorded in unit_transfer.</p>
                  <select name="to_facility_id" className="input mb-2" required>
                    <option value="">Send to…</option>
                    {facilities
                      .filter((facility) => facility.facility_id !== unit.facility_id)
                      .map((facility) => (
                        <option key={facility.facility_id} value={facility.facility_id}>
                          {facility.facility_name}
                        </option>
                      ))}
                  </select>
                  <input name="reason" className="input mb-2" placeholder="reason (optional)" />
                  <button className="btn btn-secondary btn-sm">Transfer</button>
                </form>
              ) : null}

              {terminal ? <p className="text-sm text-ink-500">This unit is {unit.current_status.toLowerCase()} and can no longer change.</p> : null}
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader title="Status history" description="Written by trg_unit_status_change, never by the application." />
        <ol className="divide-y divide-ink-100">
          {history.map((entry) => (
            <li key={entry.history_id} className="flex flex-wrap items-center gap-2 px-5 py-3 text-sm">
              <Badge tone="neutral">{entry.old_status?.replace(/_/g, " ") ?? "new"}</Badge>
              <span className="text-ink-400">→</span>
              <StatusBadge status={entry.new_status} />
              <span className="text-xs text-ink-500">{fmtDateTime(entry.changed_at)} · {relative(entry.changed_at)}</span>
              <span className="text-xs text-ink-500">by {entry.staff_name ?? "system"}</span>
              {entry.reason ? <span className="text-xs text-ink-600">— {entry.reason}</span> : null}
            </li>
          ))}
          {history.length === 0 ? <li className="px-5 py-6 text-sm text-ink-500">No status change yet.</li> : null}
        </ol>
      </Card>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="text-end text-sm font-medium text-ink-900">{children}</dd>
    </div>
  );
}
