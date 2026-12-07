import Link from "next/link";
import { listFacilities, listProducts, listUnits } from "@/lib/queries/bank";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

const STATUSES = [
  "Ready_for_Issue",
  "Needs_Testing",
  "Needs_Retesting",
  "Quarantined",
  "Issued",
  "Discarded",
  "Expired",
];

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ facility?: string; group?: string; product?: string; status?: string }>;
}) {
  const params = await searchParams;
  const filter = {
    facilityId: params.facility ? Number(params.facility) : null,
    aboRh: params.group || null,
    productCode: params.product || null,
    status: params.status || null,
  };

  const [units, facilities, products] = await Promise.all([
    listUnits(filter),
    listFacilities(),
    listProducts(),
  ]);

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Every unit with its effective status. 'Issuable' means Ready_for_Issue, inside the 72-hour window and not expired (BR6, BR11, BR16)."
        actions={<Link href="/bank" className="btn btn-secondary">Dashboard</Link>}
      />

      <Card className="mb-4">
        <form className="grid gap-3 p-4 sm:grid-cols-5" action="/bank/inventory">
          <select name="facility" defaultValue={params.facility ?? ""} className="input">
            <option value="">All facilities</option>
            {facilities.map((facility) => (
              <option key={facility.facility_id} value={facility.facility_id}>
                {facility.facility_name}
              </option>
            ))}
          </select>
          <select name="group" defaultValue={params.group ?? ""} className="input">
            <option value="">All groups</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((group) => (
              <option key={group}>{group}</option>
            ))}
          </select>
          <select name="product" defaultValue={params.product ?? ""} className="input">
            <option value="">All components</option>
            {products.map((product) => (
              <option key={product.product_code} value={product.product_code}>
                {product.component_class}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={params.status ?? ""} className="input">
            <option value="">Any status</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <button className="btn btn-primary">Filter</button>
        </form>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Group</th>
                <th>Component</th>
                <th>Facility</th>
                <th>Donor</th>
                <th>Stored</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Issuable</th>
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
                  <td className="font-semibold">{unit.abo_rh}</td>
                  <td>{unit.component_class}</td>
                  <td>{unit.facility_name}</td>
                  <td className="text-xs">{unit.donor_name}</td>
                  <td className="text-xs">{unit.storage_location}</td>
                  <td className={unit.days_to_expiry < 0 ? "font-semibold text-brand-700" : ""}>
                    {fmtDateTime(unit.expiration_date_time)}
                  </td>
                  <td><StatusBadge status={unit.effective_status} /></td>
                  <td>{unit.issuable ? "Yes" : "No"}</td>
                </tr>
              ))}
              {units.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-sm text-ink-500">No unit matches those filters.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
