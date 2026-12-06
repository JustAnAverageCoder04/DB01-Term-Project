import { Card, PageHeader } from "@/components/ui";
import { RecordDonationForm } from "@/components/forms/record-donation-form";
import { requireVerifiedOrganization } from "@/lib/auth/guards";
import { todayInKarachi } from "@/lib/donor/rules";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";

/**
 * B-07 - Record donation (FR-DON-04, A-19).
 *
 * The wireframe fields: the donor phone, the date, the note "Only that a donation
 * took place" and Save. The blood bank is identified by the session; only verified
 * banks reach this route.
 */
export default async function RecordDonationPage() {
  await requireVerifiedOrganization("/bank/record-donation");
  const locale = await getLocale();
  const t = createTranslator(locale);

  const labels: Record<string, string> = {
    "bank.record.subtitle": t("bank.record.subtitle"),
    "bank.record.donorPhone": t("bank.record.donorPhone"),
    "bank.record.phoneHint": t("bank.record.phoneHint"),
    "bank.record.note": t("bank.record.note"),
    "field.date": t("field.date"),
    "action.save": t("action.save"),
    "action.saving": t("action.saving"),
    "bank.record.saved": t("bank.record.saved"),
    "bank.record.error.phone": t("bank.record.error.phone"),
    "bank.record.error.dateInvalid": t("bank.record.error.dateInvalid"),
    "bank.record.error.dateFuture": t("bank.record.error.dateFuture"),
    "bank.record.error.donorNotFound": t("bank.record.error.donorNotFound"),
    "bank.record.error.alreadyRecorded": t("bank.record.error.alreadyRecorded"),
    "bank.record.error.generic": t("bank.record.error.generic"),
  };

  return (
    <div>
      <PageHeader title={t("nav.bank.recordDonation")} subtitle={t("bank.record.subtitle")} />
      <Card className="card-pad max-w-xl">
        <RecordDonationForm labels={labels} maxDate={todayInKarachi()} />
      </Card>
    </div>
  );
}
