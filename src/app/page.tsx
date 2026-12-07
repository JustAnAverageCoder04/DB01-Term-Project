import Link from "next/link";
import { facilityReport, homeStats } from "@/lib/queries/admin";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

const AREAS = [
  {
    href: "/donor",
    title: "Donors",
    text: "Who can give blood today — age, the 90-day gap and deferral (BR1–BR3).",
  },
  {
    href: "/bank",
    title: "Blood bank",
    text: "Record donations, split them into components, release, quarantine, discard, transfer.",
  },
  {
    href: "/lab",
    title: "Laboratory",
    text: "Screen units, record results; a reactive result quarantines the unit and defers the donor.",
  },
  {
    href: "/hospital",
    title: "Hospital",
    text: "Search every bank's stock at once, submit requests, issue compatible units.",
  },
  {
    href: "/admin",
    title: "Administration",
    text: "Facilities, staff, the product catalogue and the inventory / donation reports.",
  },
];

const STEPS = [
  {
    n: 1,
    href: "/bank/donations/new",
    title: "Record a donation",
    text: "Pick Ali Raza from “Not eligible today” and submit: the database refuses it (BR2). Then pick an eligible donor to create real units.",
  },
  {
    n: 2,
    href: "/lab",
    title: "Screen a unit",
    text: "Record HIV as Reactive: the unit is quarantined and the donor deferred by a trigger (BR5), and the unit leaves the worklist.",
  },
  {
    n: 3,
    href: "/hospital/requests/3",
    title: "Issue a unit",
    text: "Request #3 has one compatible unit waiting. Issue it and the request becomes Partially Fulfilled (BR15–BR18).",
  },
];

export default async function HomePage() {
  const [stats] = await homeStats();
  const facilities = await facilityReport();

  return (
    <>
      <PageHeader
        title="Blood Bank Management System"
        subtitle="Donors give blood, the laboratory screens it, the components are stored per bank, and hospitals search that stock and request units. Every rule is enforced by PostgreSQL — the screens only call procedures."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ready to issue" value={stats.ready} hint="units a hospital can be given now" />
        <Stat label="Awaiting tests" value={stats.testing} hint="units not yet released" />
        <Stat label="Open requests" value={stats.open_requests} hint="pending or partially fulfilled" />
        <Stat label="Donors eligible today" value={stats.donors_today} hint={`${stats.donations} donations recorded`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader
            title="Start here — three things to try"
            description="Each one shows a rule being enforced by the database rather than by the form."
          />
          <ol className="divide-y divide-ink-100">
            {STEPS.map((step) => (
              <li key={step.n} className="flex gap-3 px-5 py-4">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">
                  {step.n}
                </span>
                <div>
                  <Link href={step.href} className="text-sm font-bold text-ink-950 hover:text-brand-700">
                    {step.title} →
                  </Link>
                  <p className="mt-0.5 text-sm text-ink-500">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card>
          <CardHeader title="The five areas" description="One per role in the design (BR22)." />
          <ul className="divide-y divide-ink-100">
            {AREAS.map((area) => (
              <li key={area.href}>
                <Link href={area.href} className="block px-5 py-3 transition-colors hover:bg-ink-50">
                  <p className="text-sm font-semibold text-ink-950">{area.title}</p>
                  <p className="text-xs text-ink-500">{area.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Stock by facility"
          description="Read from v_unit_overview, the same view the inventory and search screens use."
        />
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Facility</th>
                <th>Ready</th>
                <th>In testing</th>
                <th>Quarantined</th>
                <th>Issued</th>
                <th>Discarded</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {facilities.map((row) => (
                <tr key={row.facility_id}>
                  <td className="font-medium">{row.facility_name}</td>
                  <td>{row.ready}</td>
                  <td>{row.testing}</td>
                  <td>{row.quarantined}</td>
                  <td>{row.issued}</td>
                  <td>{row.discarded}</td>
                  <td>{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
