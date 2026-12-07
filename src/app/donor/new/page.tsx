import { createDonorAction } from "@/lib/actions";
import { Card, ErrorBanner, Field, PageHeader } from "@/components/ui";

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default async function NewDonorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <>
      <PageHeader
        title="Register a donor"
        subtitle="Donor demographics and blood group. Age is checked when the donor actually gives blood (BR1), so a 17-year-old can be registered but cannot donate."
      />

      <ErrorBanner message={error} />

      <Card className="measure-wide">
        <form action={createDonorAction} className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <div className="sm:col-span-2">
            <Field label="Full name" htmlFor="full_name" required>
              <input id="full_name" name="full_name" required className="input" />
            </Field>
          </div>

          <Field label="Date of birth" htmlFor="date_of_birth" required hint="Age is calculated at donation time.">
            <input id="date_of_birth" name="date_of_birth" type="date" required className="input" />
          </Field>

          <Field label="Gender" htmlFor="gender" required>
            <select id="gender" name="gender" required className="input" defaultValue="Male">
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </select>
          </Field>

          <Field label="Blood group" htmlFor="abo_rh" required>
            <select id="abo_rh" name="abo_rh" required className="input" defaultValue="O+">
              {GROUPS.map((group) => (
                <option key={group}>{group}</option>
              ))}
            </select>
          </Field>

          <Field label="Contact number" htmlFor="contact_number" required hint="Unique — one donor record per number.">
            <input id="contact_number" name="contact_number" required placeholder="0300-1234567" className="input" />
          </Field>

          <div className="sm:col-span-2 flex justify-end gap-2">
            <a href="/donor" className="btn btn-secondary">Cancel</a>
            <button className="btn btn-primary">Register donor</button>
          </div>
        </form>
      </Card>
    </>
  );
}
