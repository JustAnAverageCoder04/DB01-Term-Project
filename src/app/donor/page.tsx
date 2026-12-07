import Link from "next/link";
import { listDonors } from "@/lib/queries/donors";
import { Badge, Card, PageHeader, ShellLink, StatusBadge } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export default async function DonorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const donors = await listDonors(q);

  return (
    <>
      <PageHeader
        title="Donors"
        subtitle="Eligibility is computed by the database view v_donor_eligibility: age between 18 and 65 (BR1), at least 90 days since the last donation (BR2) and no deferral (BR3)."
        actions={<ShellLink href="/donor/new" variant="primary">Register donor</ShellLink>}
      />

      <Card className="mb-4">
        <form className="flex flex-col gap-2 p-4 sm:flex-row" action="/donor">
          <input
            name="q"
            defaultValue={q ?? ""}
            placeholder="Search by name, phone or blood group (e.g. O+)"
            className="input"
          />
          <button className="btn btn-primary">Search</button>
        </form>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Donor</th>
                <th>Group</th>
                <th>Age</th>
                <th>Last donation</th>
                <th>Next eligible</th>
                <th>Status</th>
                <th>Eligible today</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {donors.map((donor) => (
                <tr key={donor.donor_id}>
                  <td>
                    <Link href={`/donor/${donor.donor_id}`} className="font-medium text-brand-700 hover:underline">
                      {donor.full_name}
                    </Link>
                    <p className="text-xs text-ink-500">{donor.contact_number}</p>
                  </td>
                  <td><Badge tone="neutral">{donor.abo_rh}</Badge></td>
                  <td>{donor.age}</td>
                  <td>{fmtDate(donor.last_donation_date)}</td>
                  <td>{fmtDate(donor.next_eligible_date)}</td>
                  <td><StatusBadge status={donor.eligibility_status} /></td>
                  <td>
                    {donor.can_donate ? <Badge tone="ok">Yes</Badge> : <Badge tone="warn">No</Badge>}
                  </td>
                  <td className="text-end">
                    <Link href={`/donor/${donor.donor_id}`} className="text-sm text-brand-700 hover:underline">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
              {donors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-sm text-ink-500">
                    No donor matches that search.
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
