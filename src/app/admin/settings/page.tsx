import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/guards";
import { getLocale } from "@/lib/i18n/server";
import { createTranslator } from "@/lib/i18n";
import { loadAdminSettings } from "@/lib/admin/settings-data";
import { AdminSettingsForm } from "@/components/forms/admin-settings-form";

/**
 * A-08 - Settings + areas (Module 16.5 / FR-ADM-10).
 *
 * All values live in the `settings` table, so the administrator can change the
 * matching distances/weights, monitoring thresholds/windows, compatibility
 * table and Karachi areas without a code change.
 */
export default async function AdminSettingsPage() {
  await requireAdmin();
  const locale = await getLocale();
  const t = createTranslator(locale);
  const initial = await loadAdminSettings();

  return (
    <div>
      <PageHeader
        title={t("nav.admin.settings")}
        subtitle={t("admin.settings.subtitle")}
      />

      <AdminSettingsForm
        initial={initial}
        labels={{
          matching: t("admin.settings.matching"),
          criticalDistance: t("admin.settings.criticalDistance"),
          urgentDistance: t("admin.settings.urgentDistance"),
          campaignDistance: t("admin.settings.campaignDistance"),
          proximityWeight: t("admin.settings.proximityWeight"),
          recencyWeight: t("admin.settings.recencyWeight"),
          weightsHint: t("admin.settings.weightsHint"),
          recencyCap: t("admin.settings.recencyCap"),
          minInterval: t("admin.settings.minInterval"),
          urgentHours: t("admin.settings.urgentHours"),
          urgentBatch: t("admin.settings.urgentBatch"),
          criticalMinutes: t("admin.settings.criticalMinutes"),
          distanceExtension: t("admin.settings.distanceExtension"),
          holdHours: t("admin.settings.holdHours"),
          monitoring: t("admin.settings.monitoring"),
          lowStockThreshold: t("admin.settings.lowStockThreshold"),
          expiryWindows: t("admin.settings.expiryWindows"),
          alertRepeat: t("admin.settings.alertRepeat"),
          evaluationInterval: t("admin.settings.evaluationInterval"),
          compatibility: t("admin.settings.compatibility"),
          compatibilityHint: t("admin.settings.compatibilityHint"),
          sameGroup: t("admin.settings.sameGroup"),
          areas: t("admin.settings.areas"),
          areaNameEn: t("admin.settings.areaNameEn"),
          areaNameUr: t("admin.settings.areaNameUr"),
          areaLat: t("admin.settings.areaLat"),
          areaLng: t("admin.settings.areaLng"),
          addArea: t("admin.settings.addArea"),
          removeArea: t("admin.settings.removeArea"),
          save: t("admin.settings.save"),
          saving: t("admin.settings.saving"),
          saved: t("admin.settings.saved"),
          error: t("admin.settings.error"),
          invalid: t("admin.settings.invalid"),
          days: t("admin.settings.days"),
          hours: t("admin.settings.hours"),
          km: t("admin.settings.km"),
        }}
      />
    </div>
  );
}
