import Link from "next/link";
import { createRequestAction } from "@/lib/actions";
import { listFacilities, listProducts } from "@/lib/queries/bank";
import { listHospitals, listPatients } from "@/lib/queries/hospital";
import { Card, ErrorBanner, Field, PageHeader } from "@/components/ui";
import { toLocalInput } from "@/lib/format";

export default async function NewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; group?: string; product?: string }>;
}) {
  const { error, group, product } = await searchParams;
  const [hospitals, patients, products] = await Promise.all([
    listHospitals(),
    listPatients(),
    listProducts(),
  ]);
  // facilities are not used on this screen but listing them keeps the query module honest
  await listFacilities();

  return (
    <>
      <PageHeader
        title="New blood request"
        subtitle="Quantity, urgency and the needed-by deadline are CHECK-constrained. The request is validated again when a unit is issued against it."
        actions={<Link href="/hospital/requests" className="btn btn-secondary">Cancel</Link>}
      />

      <ErrorBanner message={error} />

      <Card>
        <form action={createRequestAction} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <Field label="Hospital" htmlFor="hospital_id" required>
            <select id="hospital_id" name="hospital_id" required className="input">
              {hospitals.map((hospital) => (
                <option key={hospital.hospital_id} value={hospital.hospital_id}>
                  {hospital.hospital_name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Patient" htmlFor="patient_id" required hint="Patients are registered per hospital (MRN).">
            <select id="patient_id" name="patient_id" required className="input">
              {patients.map((patient) => (
                <option key={patient.patient_id} value={patient.patient_id}>
                  {patient.full_name} — {patient.mrn} — {patient.abo_rh} (hospital {patient.hospital_id})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Required blood group" htmlFor="abo_rh" required>
            <select id="abo_rh" name="abo_rh" required className="input" defaultValue={group ?? "O+"}>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>

          <Field label="Component" htmlFor="product_code" required>
            <select id="product_code" name="product_code" required className="input" defaultValue={product ?? "E0001"}>
              {products.map((item) => (
                <option key={item.product_code} value={item.product_code}>
                  {item.component_class} ({item.product_code})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Units required" htmlFor="quantity" required>
            <input id="quantity" name="quantity" type="number" min={1} max={20} defaultValue={1} required className="input" />
          </Field>

          <Field label="Urgency" htmlFor="urgency" required hint="Emergency is ranked above Urgent, above Routine (BR14).">
            <select id="urgency" name="urgency" required className="input" defaultValue="Urgent">
              <option value="Emergency">Emergency</option>
              <option value="Urgent">Urgent</option>
              <option value="Routine">Routine</option>
            </select>
          </Field>

          <div className="sm:col-span-2">
            <Field
              label="Needed by"
              htmlFor="needed_by"
              hint="The request expires automatically once this time passes without being fulfilled (BR13)."
            >
              <input
                id="needed_by"
                name="needed_by"
                type="datetime-local"
                className="input"
                defaultValue={toLocalInput(new Date(Date.now() + 6 * 3600_000))}
              />
            </Field>
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2">
            <Link href="/hospital" className="btn btn-secondary">Cancel</Link>
            <button className="btn btn-primary">Submit request</button>
          </div>
        </form>
      </Card>
    </>
  );
}
