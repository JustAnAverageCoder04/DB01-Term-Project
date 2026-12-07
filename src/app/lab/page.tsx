import Link from "next/link";
import { recordTestAction, releaseFromLabAction } from "@/lib/actions";
import { REQUIRED_TESTS, labWorklist, sampleWorklist, technicians } from "@/lib/queries/lab";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export default async function LabPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { ok, error } = await searchParams;
  const [worklist, samples, staff] = await Promise.all([labWorklist(), sampleWorklist(), technicians()]);

  return (
    <>
      <PageHeader
        title="Laboratory"
        subtitle="Units waiting for screening. A unit may only be released when ABO/Rh, HIV, HBV, HCV, Syphilis, Malaria and the antibody screen are all completed and non-reactive (BR4)."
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

      <div className="space-y-3">
        {worklist.map((unit) => {
          const missing = REQUIRED_TESTS.filter((test) => !unit.completed_tests.includes(test));
          return (
            <Card key={unit.unit_id}>
              <div className="grid gap-4 p-5 lg:grid-cols-[1.2fr_1.6fr]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/bank/units/${unit.unit_id}`} className="font-mono text-sm font-semibold text-brand-700 hover:underline">
                      {unit.unit_label}
                    </Link>
                    <Badge tone="neutral">{unit.abo_rh}</Badge>
                    <StatusBadge status={unit.effective_status} />
                    {unit.reactive_tests > 0 ? <Badge tone="danger">reactive</Badge> : null}
                  </div>
                  <p className="mt-1 text-sm text-ink-700">
                    {unit.component_class} · {unit.facility_name}
                  </p>
                  <p className="text-xs text-ink-500">
                    Donor {unit.donor_name} · expires {fmtDateTime(unit.expiration_date_time)} ({unit.days_to_expiry} d)
                  </p>
                  <p className="mt-2 text-xs text-ink-600">
                    Completed: {unit.completed_tests.length} / {REQUIRED_TESTS.length}
                    {missing.length > 0 ? ` — still missing ${missing.join(", ")}` : " — panel complete"}
                  </p>
                  {missing.length === 0 ? (
                    <form action={releaseFromLabAction} className="mt-2">
                      <input type="hidden" name="unit_id" value={unit.unit_id} />
                      <button className="btn btn-primary btn-sm">Release for issue</button>
                    </form>
                  ) : null}
                </div>

                <form action={recordTestAction} className="grid gap-2 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-end">
                  <input type="hidden" name="unit_id" value={unit.unit_id} />
                  <label className="text-xs text-ink-600">
                    Test
                    <select name="test_type" className="input mt-1 py-2 text-sm" defaultValue={missing[0] ?? "Antibody Screen"}>
                      {REQUIRED_TESTS.map((test) => (
                        <option key={test}>{test}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-ink-600">
                    Result
                    <select name="result_value" className="input mt-1 py-2 text-sm" defaultValue="Non-reactive">
                      <option>Non-reactive</option>
                      <option>Reactive</option>
                      {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((group) => (
                        <option key={group}>{group}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-ink-600">
                    Technician
                    <select name="technician_id" className="input mt-1 py-2 text-sm">
                      {staff.map((member) => (
                        <option key={member.staff_id} value={member.staff_id}>
                          {member.full_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="btn btn-primary btn-sm">Record</button>
                  <p className="text-xs text-ink-500 sm:col-span-4">
                    Blood group for the ABO/Rh test, <em>Non-reactive</em> or <em>Reactive</em> for screening.
                    A reactive result quarantines the unit and defers the donor (BR5); the unit then leaves
                    this list.
                  </p>
                </form>
              </div>
            </Card>
          );
        })}

        {worklist.length === 0 ? (
          <EmptyState
            title="No unit is waiting for testing"
            description="Every unit in store is either released, issued, quarantined or discarded."
          />
        ) : null}
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Crossmatch samples"
          description="A sample is valid for 72 hours after collection; the issue trigger refuses an older one (BR17)."
        />
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Sample</th>
                <th>Patient</th>
                <th>Request</th>
                <th>Needs</th>
                <th>Collected</th>
                <th>Age</th>
                <th>Status</th>
                <th>Valid</th>
              </tr>
            </thead>
            <tbody>
              {samples.map((sample) => (
                <tr key={sample.sample_id}>
                  <td>{sample.sample_id}</td>
                  <td>{sample.patient_name}</td>
                  <td>
                    <Link href={`/hospital/requests/${sample.request_id}`} className="text-brand-700 hover:underline">
                      #{sample.request_id}
                    </Link>
                  </td>
                  <td>{sample.required_abo_rh} · {sample.requested_product_code}</td>
                  <td className="text-xs">{fmtDateTime(sample.collected_at)}</td>
                  <td>{sample.hours_old} h</td>
                  <td><StatusBadge status={sample.testing_status} /></td>
                  <td>{sample.still_valid ? <Badge tone="ok">yes</Badge> : <Badge tone="danger">expired</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
