import Link from "next/link";
import { notFound } from "next/navigation";
import { donorDonations, getDonor } from "@/lib/queries/donors";
import { Badge, Card, CardHeader, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDate, fmtDateTime } from "@/lib/format";

export default async function DonorPage({ params }: { params: Promise<{ id: string }> }) {
  const donorId = Number((await params).id);
  if (!Number.isFinite(donorId)) notFound();

  const donor = await getDonor(donorId);
  if (!donor) notFound();

  const donations = await donorDonations(donorId);

  return (
    <>
      <PageHeader
        title={donor.full_name}
        subtitle={`${donor.abo_rh} · ${donor.gender} · ${donor.age} years old · ${donor.contact_number}`}
        actions={
          <Link href="/donor" className="btn btn-secondary">
            Back to donors
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Eligibility" description="From v_donor_eligibility (BR1–BR3)" />
          <dl className="divide-y divide-ink-100 px-5 pb-4">
            <Row label="Status">
              <StatusBadge status={donor.eligibility_status} />
            </Row>
            <Row label="Eligible today">
              {donor.can_donate ? <Badge tone="ok">Yes</Badge> : <Badge tone="warn">No</Badge>}
            </Row>
            <Row label="Age">{donor.age} years</Row>
            <Row label="Last donation">{fmtDate(donor.last_donation_date)}</Row>
            <Row label="Next eligible">{fmtDate(donor.next_eligible_date)}</Row>
            <Row label="Days since last">
              {donor.days_since_last_donation ?? "never donated"}
            </Row>
          </dl>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Donation history"
            description="One row per collection, with the number of component units it produced."
          />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>DIN</th>
                  <th>Date</th>
                  <th>Facility</th>
                  <th>Type</th>
                  <th>Volume</th>
                  <th>Units</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((donation) => (
                  <tr key={donation.din}>
                    <td className="font-mono text-xs">
                      <Link href={`/bank/donations/${donation.din}`} className="text-brand-700 hover:underline">
                        {donation.din}
                      </Link>
                    </td>
                    <td>{fmtDateTime(donation.collection_date_time)}</td>
                    <td>{donation.facility_name}</td>
                    <td>{donation.donation_type}</td>
                    <td>{donation.volume_ml} ml</td>
                    <td>{donation.units}</td>
                    <td><StatusBadge status={donation.status} /></td>
                  </tr>
                ))}
                {donations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-ink-500">
                      This donor has not donated yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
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
