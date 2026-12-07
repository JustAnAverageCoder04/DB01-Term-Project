import Link from "next/link";
import { notFound } from "next/navigation";
import { donationUnits, getDonation } from "@/lib/queries/bank";
import { Badge, Card, CardHeader, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

/**
 * Where a recorded donation ends up: the donation row, and the component units
 * split_donation() created from it. This is the page the "Record donation"
 * form redirects to, so the result of the action is visible immediately.
 */
export default async function DonationPage({
  params,
  searchParams,
}: {
  params: Promise<{ din: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { din } = await params;
  const { ok, error } = await searchParams;

  const donation = await getDonation(din);
  if (!donation) notFound();

  const units = await donationUnits(din);
  const totalMl = units.reduce((sum, unit) => sum + unit.volume_ml, 0);

  return (
    <>
      <PageHeader
        title={`Donation ${donation.din}`}
        subtitle={`${donation.donor_name} (${donation.donor_group}) · ${donation.facility_name} · recorded by ${donation.collector}`}
        actions={
          <Link href={`/donor/${donation.donor_id}`} className="btn btn-secondary">
            Donor profile
          </Link>
        }
      />

      {ok ? (
        <div className="mb-4 rounded-xl border border-ok-200 bg-ok-50 px-4 py-3 text-sm text-ok-900">{ok}</div>
      ) : null}
      {error ? (
        <div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">{error}</div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardHeader title="Collection" description="The donation row, as stored." />
          <dl className="divide-y divide-ink-100 px-5 pb-4">
            <Row label="DIN"><span className="font-mono text-xs">{donation.din}</span></Row>
            <Row label="Status"><StatusBadge status={donation.status} /></Row>
            <Row label="Collected">{fmtDateTime(donation.collection_date_time)}</Row>
            <Row label="Donor">
              <Link href={`/donor/${donation.donor_id}`} className="text-brand-700 hover:underline">
                {donation.donor_name}
              </Link>
            </Row>
            <Row label="Group"><Badge tone="neutral">{donation.donor_group}</Badge></Row>
            <Row label="Type">{donation.donation_type}</Row>
            <Row label="Volume">{donation.volume_ml} ml</Row>
            <Row label="Container">{donation.container_catalog_no}</Row>
            <Row label="Lot">{donation.container_lot_no}</Row>
          </dl>
        </Card>

        <Card>
          <CardHeader
            title={`Component units (${units.length})`}
            description="Created by split_donation(); each has its own product code, expiry and storage location."
          />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Unit</th>
                  <th>Component</th>
                  <th>Group</th>
                  <th>Volume</th>
                  <th>Storage</th>
                  <th>Expires</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit) => (
                  <tr key={unit.unit_id}>
                    <td>
                      <Link href={`/bank/units/${unit.unit_id}`} className="font-mono text-xs text-brand-700 hover:underline">
                        {unit.unit_label}
                      </Link>
                    </td>
                    <td>{unit.component_class}</td>
                    <td>{unit.abo_rh}</td>
                    <td>{unit.volume_ml} ml</td>
                    <td>{unit.storage_location}</td>
                    <td>{fmtDateTime(unit.expiration_date_time)}</td>
                    <td><StatusBadge status={unit.effective_status} /></td>
                  </tr>
                ))}
                {units.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-ink-500">
                      This donation was not split into components.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {units.length > 0 ? (
            <p className="border-t border-ink-100 px-5 py-3 text-xs text-ink-500">
              {units.length} units · {totalMl} ml in total · every unit starts as Needs_Testing (BR4).
            </p>
          ) : null}
        </Card>
      </div>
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
