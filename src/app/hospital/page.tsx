import Link from "next/link";
import { listFacilities, listProducts } from "@/lib/queries/bank";
import { searchInventory } from "@/lib/queries/hospital";
import { Badge, Card, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export default async function HospitalPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; product?: string; facility?: string }>;
}) {
  const params = await searchParams;
  const [results, facilities, products] = await Promise.all([
    searchInventory({
      aboRh: params.group,
      productCode: params.product,
      facilityId: params.facility ? Number(params.facility) : undefined,
    }),
    listFacilities(),
    listProducts(),
  ]);

  return (
    <>
      <PageHeader
        title="Central blood availability"
        subtitle="One search across every blood bank in the city (BR19). Only units that are Ready_for_Issue, inside the 72-hour screening window and not expired are shown — that filtering is done by v_central_inventory."
        actions={<Link href="/hospital/requests" className="btn btn-secondary">My requests</Link>}
      />

      <Card className="mb-4">
        <form className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_1fr_auto]" action="/hospital">
          <label className="text-xs text-ink-600">
            Blood group
            <select name="group" defaultValue={params.group ?? ""} className="input mt-1">
              <option value="">Any group</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((group) => (
                <option key={group}>{group}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-ink-600">
            Component
            <select name="product" defaultValue={params.product ?? ""} className="input mt-1">
              <option value="">Any component</option>
              {products.map((product) => (
                <option key={product.product_code} value={product.product_code}>
                  {product.component_class}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-ink-600">
            Facility
            <select name="facility" defaultValue={params.facility ?? ""} className="input mt-1">
              <option value="">Any facility</option>
              {facilities.map((facility) => (
                <option key={facility.facility_id} value={facility.facility_id}>
                  {facility.facility_name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-primary self-end">Search</button>
        </form>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Facility</th>
                <th>Address</th>
                <th>Group</th>
                <th>Component</th>
                <th>Units</th>
                <th>Earliest expiry</th>
                <th>Last tested</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {results.map((row) => (
                <tr key={`${row.facility_id}-${row.abo_rh}-${row.product_code}`}>
                  <td className="font-medium">{row.facility_name}</td>
                  <td className="text-xs text-ink-500">{row.facility_address}</td>
                  <td><Badge tone="neutral">{row.abo_rh}</Badge></td>
                  <td>{row.component_class}</td>
                  <td className="font-semibold">{row.units_available}</td>
                  <td>{fmtDate(row.earliest_expiry)}</td>
                  <td>{fmtDate(row.last_tested_at)}</td>
                  <td className="text-end">
                    <Link
                      href={`/hospital/requests/new?group=${row.abo_rh}&product=${row.product_code}`}
                      className="btn btn-secondary btn-sm"
                    >
                      Request
                    </Link>
                  </td>
                </tr>
              ))}
              {results.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center">
                    <p className="text-sm font-semibold text-ink-900">No available stock for that search.</p>
                    <p className="mt-1 text-sm text-ink-500">
                      Nothing that is issuable right now matches — try another group or component.
                    </p>
                    <Link href="/hospital/requests/new" className="btn btn-primary btn-sm mt-3">
                      Create a request
                    </Link>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-3 flex items-center gap-2 text-xs text-ink-500">
        <StatusBadge status="Ready_for_Issue" /> the only status included in this list.
      </p>
    </>
  );
}
