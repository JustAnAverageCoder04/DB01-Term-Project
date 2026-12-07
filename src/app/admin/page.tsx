import { adminSummary, donationReport, facilityReport, productList, staffList } from "@/lib/queries/admin";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";

export default async function AdminPage() {
  const [summary] = await adminSummary();
  const [facilities, donations, staff, products] = await Promise.all([
    facilityReport(),
    donationReport(),
    staffList(),
    productList(),
  ]);

  return (
    <>
      <PageHeader
        title="Administration"
        subtitle="Reference data and the aggregate reports. The numbers are computed by SQL (FILTER / GROUP BY), not by the application."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Facilities" value={summary.facilities} />
        <Stat label="Staff" value={summary.staff} />
        <Stat label="Donors" value={summary.donors} hint={`${summary.donations} donations`} />
        <Stat label="Units" value={summary.units} hint={`${summary.issues} issued`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Inventory by facility" description="grouped v_unit_overview, split by effective status" />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Ready</th>
                  <th>Testing</th>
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

        <Card>
          <CardHeader title="Donation activity" description="counts per facility, including scheduled appointments" />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Donations</th>
                  <th>Completed</th>
                  <th>Scheduled</th>
                  <th>Units produced</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((row) => (
                  <tr key={row.facility_name}>
                    <td className="font-medium">{row.facility_name}</td>
                    <td>{row.donations}</td>
                    <td>{row.completed}</td>
                    <td>{row.scheduled}</td>
                    <td>{row.units_produced}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Staff" description="role drives which area a person works in (BR22)" />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Facility</th>
                  <th>Contact</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.staff_id}>
                    <td className="font-medium">{member.full_name}</td>
                    <td>{member.role}</td>
                    <td>{member.facility_name}</td>
                    <td className="text-xs">{member.email}<br />{member.phone}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="ISBT-128 product catalogue" description="shelf life (BR9) and storage range (BR10)" />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Component</th>
                  <th>Shelf life</th>
                  <th>Storage</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.product_code}>
                    <td className="font-mono text-xs">{product.product_code}</td>
                    <td>{product.component_class}</td>
                    <td>{product.shelf_life_days} days</td>
                    <td>{product.storage_temp_min} to {product.storage_temp_max} °C</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
