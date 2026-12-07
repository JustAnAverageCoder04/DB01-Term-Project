import Link from "next/link";
import { recordDonationAction } from "@/lib/actions";
import { donorsForDonation, listProducts, staffWithFacility } from "@/lib/queries/bank";
import { Card, ErrorBanner, Field, PageHeader } from "@/components/ui";

export default async function NewDonationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const [donors, staff, products] = await Promise.all([
    donorsForDonation(),
    staffWithFacility(),
    listProducts(),
  ]);

  const eligible = donors.filter((donor) => donor.can_donate);
  const ineligible = donors.filter((donor) => !donor.can_donate);

  return (
    <>
      <PageHeader
        title="Record a donation"
        subtitle="Step 1 pick the donor, step 2 the person taking it, step 3 which components to split into. The facility comes from the staff member and the DIN from the database."
        actions={<Link href="/bank" className="btn btn-secondary">Cancel</Link>}
      />

      <ErrorBanner message={error} />

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <form action={recordDonationAction} className="space-y-6 p-5 sm:p-6">
            {/* ------------------------------------------------------------------ */}
            <section>
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink-600">
                1 · Donor
              </h2>
              <p className="mb-3 mt-1 text-sm text-ink-500">
                These donors are eligible today (age, 90-day gap and deferral all pass).
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {eligible.map((donor, index) => (
                  <label
                    key={donor.donor_id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink-200 px-3 py-2.5 hover:bg-ink-50"
                  >
                    <input
                      type="radio"
                      name="donor_id"
                      value={donor.donor_id}
                      defaultChecked={index === 0}
                      required
                      className="mt-0.5 h-4 w-4"
                    />
                    <span className="text-sm">
                      <span className="font-medium">{donor.full_name}</span>
                      <span className="block text-xs text-ink-500">
                        {donor.abo_rh} · {donor.contact_number}
                      </span>
                    </span>
                  </label>
                ))}
                {eligible.length === 0 ? (
                  <p className="text-sm text-brand-700">
                    No donor is eligible right now — everybody donated in the last 90 days.
                  </p>
                ) : null}
              </div>

              <details className="mt-3 rounded-xl border border-dashed border-ink-300 px-3 py-2.5">
                <summary className="cursor-pointer text-sm font-medium text-ink-700">
                  Not eligible today ({ineligible.length}) — choose one to see the database refuse it
                </summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {ineligible.map((donor) => (
                    <label
                      key={donor.donor_id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink-200 px-3 py-2.5 hover:bg-ink-50"
                    >
                      <input type="radio" name="donor_id" value={donor.donor_id} className="mt-0.5 h-4 w-4" />
                      <span className="text-sm">
                        <span className="font-medium">{donor.full_name}</span>
                        <span className="block text-xs text-brand-700">
                          {donor.eligibility_status !== "Eligible"
                            ? donor.eligibility_status
                            : donor.days_since_last_donation !== null
                              ? `donated ${donor.days_since_last_donation} days ago`
                              : "not eligible"}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </details>
            </section>

            {/* ------------------------------------------------------------------ */}
            <section className="border-t border-ink-100 pt-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-600">
                2 · Collection
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Recorded by"
                  htmlFor="staff_id"
                  required
                  hint="The donation is booked at this person's facility."
                >
                  <select id="staff_id" name="staff_id" required className="input">
                    {staff.map((member) => (
                      <option key={member.staff_id} value={member.staff_id}>
                        {member.full_name} — {member.facility_name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Donation type" htmlFor="donation_type" required>
                  <select id="donation_type" name="donation_type" className="input" defaultValue="Whole Blood">
                    <option>Whole Blood</option>
                    <option>Apheresis</option>
                  </select>
                </Field>

                <Field label="Volume (ml)" htmlFor="volume_ml" required hint="200–600 ml (CHECK constraint).">
                  <input
                    id="volume_ml"
                    name="volume_ml"
                    type="number"
                    min={200}
                    max={600}
                    defaultValue={450}
                    required
                    className="input"
                  />
                </Field>

                <Field label="Container catalogue no." htmlFor="container_catalog_no" required>
                  <input
                    id="container_catalog_no"
                    name="container_catalog_no"
                    defaultValue="MACO-4R"
                    required
                    className="input"
                  />
                </Field>

                <Field label="Container lot no." htmlFor="container_lot_no" required>
                  <input
                    id="container_lot_no"
                    name="container_lot_no"
                    defaultValue="LOT-2026-99"
                    required
                    className="input"
                  />
                </Field>
              </div>
            </section>

            {/* ------------------------------------------------------------------ */}
            <section className="border-t border-ink-100 pt-5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-ink-600">
                3 · Components
              </h2>
              <p className="hint mb-3">
                split_donation() creates one unit per ticked component, with the expiry from
                product_reference.shelf_life_days (BR7, BR9).
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {products.map((product) => (
                  <label
                    key={product.product_code}
                    className="flex items-start gap-2.5 rounded-xl border border-ink-200 px-3 py-2.5"
                  >
                    <input
                      type="checkbox"
                      name="product_codes"
                      value={product.product_code}
                      defaultChecked={product.component_class === "Red Cells"}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span className="text-sm">
                      <span className="font-medium">{product.component_class}</span>
                      <span className="block text-xs text-ink-500">
                        {product.product_code} · {product.shelf_life_days} days ·{" "}
                        {product.storage_temp_min} to {product.storage_temp_max} °C
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </section>

            <div className="flex justify-end gap-2 border-t border-ink-100 pt-5">
              <Link href="/bank" className="btn btn-secondary">Cancel</Link>
              <button className="btn btn-primary">Record donation</button>
            </div>
          </form>
        </Card>

        <div className="space-y-3">
          <Card className="card-pad">
            <p className="text-sm font-bold text-ink-950">What happens on submit</p>
            <ol className="mt-2 space-y-1.5 text-sm text-ink-600">
              <li>1. The trigger checks age, deferral and the 90-day gap (BR1–BR3).</li>
              <li>2. It generates the 13-character DIN (BR8).</li>
              <li>3. split_donation() creates one unit per component (BR7).</li>
              <li>4. You land on the donation page showing the units it produced.</li>
            </ol>
          </Card>

          <Card className="card-pad">
            <p className="text-sm font-bold text-ink-950">Try both outcomes</p>
            <p className="mt-1 text-sm text-ink-600">
              <strong>Refused:</strong> open <em>Not eligible today</em>, pick <strong>Ali Raza</strong>, submit.
              The database replies with the date he becomes eligible again (BR2).
            </p>
            <p className="mt-2 text-sm text-ink-600">
              <strong>Accepted:</strong> pick anyone in the eligible list, keep <em>Red Cells</em> ticked, submit.
              You land on the donation page with the units it created.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
