"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Checkbox, Field, TextInput } from "@/components/ui";
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  type AdminSettings,
  type AreaEntry,
  type BloodComponent,
  type BloodGroup,
} from "@/lib/admin/settings";

export interface SettingsLabels {
  matching: string;
  criticalDistance: string;
  urgentDistance: string;
  campaignDistance: string;
  proximityWeight: string;
  recencyWeight: string;
  weightsHint: string;
  recencyCap: string;
  minInterval: string;
  urgentHours: string;
  urgentBatch: string;
  criticalMinutes: string;
  distanceExtension: string;
  holdHours: string;
  monitoring: string;
  lowStockThreshold: string;
  expiryWindows: string;
  alertRepeat: string;
  evaluationInterval: string;
  compatibility: string;
  compatibilityHint: string;
  sameGroup: string;
  areas: string;
  areaNameEn: string;
  areaNameUr: string;
  areaLat: string;
  areaLng: string;
  addArea: string;
  removeArea: string;
  save: string;
  saving: string;
  saved: string;
  error: string;
  invalid: string;
  days: string;
  hours: string;
  km: string;
}

interface FieldDef {
  key: keyof AdminSettings["matching"];
  label: string;
  step: string;
}

const MATCHING_FIELDS: FieldDef[] = [
  { key: "critical_distance_km", label: "criticalDistance", step: "1" },
  { key: "urgent_distance_km", label: "urgentDistance", step: "1" },
  { key: "campaign_notice_distance_km", label: "campaignDistance", step: "1" },
  { key: "proximity_weight", label: "proximityWeight", step: "0.05" },
  { key: "recency_weight", label: "recencyWeight", step: "0.05" },
  { key: "recency_cap_days", label: "recencyCap", step: "1" },
  { key: "minimum_notification_interval_days", label: "minInterval", step: "1" },
  { key: "urgent_escalation_after_hours", label: "urgentHours", step: "1" },
  { key: "urgent_escalation_batch", label: "urgentBatch", step: "1" },
  { key: "critical_escalation_after_minutes", label: "criticalMinutes", step: "1" },
  { key: "critical_distance_extension_km", label: "distanceExtension", step: "1" },
  { key: "reservation_hold_hours", label: "holdHours", step: "1" },
];

export function AdminSettingsForm({
  initial,
  labels,
}: {
  initial: AdminSettings;
  labels: SettingsLabels;
}) {
  const router = useRouter();
  const [form, setForm] = useState<AdminSettings>(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errors, setErrors] = useState<string[]>([]);

  function setMatching(key: keyof AdminSettings["matching"], value: string) {
    setForm((current) => ({
      ...current,
      matching: { ...current.matching, [key]: Number(value) },
    }));
  }

  function setMonitoring(key: "default_low_stock_threshold" | "alert_repeat_hours" | "evaluation_interval_minutes", value: string) {
    setForm((current) => ({
      ...current,
      monitoring: { ...current.monitoring, [key]: Number(value) },
    }));
  }

  function setWindow(component: BloodComponent, value: string) {
    setForm((current) => ({
      ...current,
      monitoring: {
        ...current.monitoring,
        expiry_warning_days: { ...current.monitoring.expiry_warning_days, [component]: Number(value) },
      },
    }));
  }

  function toggleCompatibility(donor: BloodGroup, recipient: BloodGroup, checked: boolean) {
    setForm((current) => {
      const existing = current.compatibility.donor_to_recipient[donor] ?? [];
      const next = checked
        ? [...new Set([...existing, recipient])]
        : existing.filter((group) => group !== recipient);
      return {
        ...current,
        compatibility: {
          ...current.compatibility,
          donor_to_recipient: { ...current.compatibility.donor_to_recipient, [donor]: next },
        },
      };
    });
  }

  function setArea(index: number, key: keyof AreaEntry, value: string) {
    setForm((current) => ({
      ...current,
      areas: current.areas.map((area, position) =>
        position === index
          ? { ...area, [key]: key === "lat" || key === "lng" ? Number(value) : value }
          : area,
      ),
    }));
  }

  function addArea() {
    setForm((current) => ({
      ...current,
      areas: [...current.areas, { name_en: "", name_ur: "", lat: 24.86, lng: 67.01 }],
    }));
  }

  function removeArea(index: number) {
    setForm((current) => ({ ...current, areas: current.areas.filter((_, position) => position !== index) }));
  }

  async function submit() {
    setStatus("saving");
    setErrors([]);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        errors?: { field: string; message: string }[];
      };
      if (!data.ok) {
        setStatus("error");
        setErrors((data.errors ?? []).map((error) => `${error.field}: ${error.message}`));
        return;
      }
      setStatus("saved");
      router.refresh();
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="space-y-5">
      <Card className="card-pad">
        <h2 className="mb-3 text-base font-bold text-ink-950">{labels.matching}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MATCHING_FIELDS.map((field) => (
            <Field key={field.key} label={labels[field.label as keyof SettingsLabels]} htmlFor={`matching-${field.key}`}>
              <TextInput
                id={`matching-${field.key}`}
                type="number"
                step={field.step}
                min={0}
                value={form.matching[field.key]}
                onChange={(event) => setMatching(field.key, event.target.value)}
              />
            </Field>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-500">{labels.weightsHint}</p>
      </Card>

      <Card className="card-pad">
        <h2 className="mb-3 text-base font-bold text-ink-950">{labels.monitoring}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={labels.lowStockThreshold} htmlFor="monitoring-low">
            <TextInput
              id="monitoring-low"
              type="number"
              min={0}
              value={form.monitoring.default_low_stock_threshold}
              onChange={(event) => setMonitoring("default_low_stock_threshold", event.target.value)}
            />
          </Field>
          <Field label={labels.alertRepeat} htmlFor="monitoring-repeat">
            <TextInput
              id="monitoring-repeat"
              type="number"
              min={1}
              value={form.monitoring.alert_repeat_hours}
              onChange={(event) => setMonitoring("alert_repeat_hours", event.target.value)}
            />
          </Field>
          <Field label={labels.evaluationInterval} htmlFor="monitoring-eval">
            <TextInput
              id="monitoring-eval"
              type="number"
              min={5}
              value={form.monitoring.evaluation_interval_minutes}
              onChange={(event) => setMonitoring("evaluation_interval_minutes", event.target.value)}
            />
          </Field>
        </div>
        <h3 className="mb-2 mt-4 text-sm font-bold text-ink-800">{labels.expiryWindows}</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BLOOD_COMPONENTS.map((component) => (
            <Field key={component} label={component} htmlFor={`window-${component}`}>
              <TextInput
                id={`window-${component}`}
                type="number"
                min={0}
                value={form.monitoring.expiry_warning_days[component]}
                onChange={(event) => setWindow(component, event.target.value)}
              />
            </Field>
          ))}
        </div>
      </Card>

      <Card className="card-pad">
        <h2 className="mb-2 text-base font-bold text-ink-950">{labels.compatibility}</h2>
        <p className="mb-3 text-xs text-ink-500">{labels.compatibilityHint}</p>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>{labels.compatibility}</th>
                {BLOOD_GROUPS.map((group) => (
                  <th key={group}>{group}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {BLOOD_GROUPS.map((donor) => (
                <tr key={donor}>
                  <th scope="row">{donor}</th>
                  {BLOOD_GROUPS.map((recipient) => (
                    <td key={recipient} className="text-center">
                      <Checkbox
                        label={<span className="sr-only">{`${donor} → ${recipient}`}</span>}
                        checked={(form.compatibility.donor_to_recipient[donor] ?? []).includes(recipient)}
                        onChange={(event) => toggleCompatibility(donor, recipient, event.target.checked)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-500">{labels.sameGroup}</p>
      </Card>

      <Card className="card-pad">
        <h2 className="mb-3 text-base font-bold text-ink-950">{labels.areas}</h2>
        <div className="space-y-3">
          {form.areas.map((area, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_6rem_6rem_auto] sm:items-end">
              <Field label={labels.areaNameEn} htmlFor={`area-en-${index}`}>
                <TextInput
                  id={`area-en-${index}`}
                  value={area.name_en}
                  onChange={(event) => setArea(index, "name_en", event.target.value)}
                />
              </Field>
              <Field label={labels.areaNameUr} htmlFor={`area-ur-${index}`}>
                <TextInput
                  id={`area-ur-${index}`}
                  value={area.name_ur}
                  onChange={(event) => setArea(index, "name_ur", event.target.value)}
                  dir="rtl"
                />
              </Field>
              <Field label={labels.areaLat} htmlFor={`area-lat-${index}`}>
                <TextInput
                  id={`area-lat-${index}`}
                  type="number"
                  step="0.0001"
                  value={area.lat}
                  onChange={(event) => setArea(index, "lat", event.target.value)}
                />
              </Field>
              <Field label={labels.areaLng} htmlFor={`area-lng-${index}`}>
                <TextInput
                  id={`area-lng-${index}`}
                  type="number"
                  step="0.0001"
                  value={area.lng}
                  onChange={(event) => setArea(index, "lng", event.target.value)}
                />
              </Field>
              <Button type="button" variant="secondary" size="sm" onClick={() => removeArea(index)}>
                {labels.removeArea}
              </Button>
            </div>
          ))}
        </div>
        <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={addArea}>
          {labels.addArea}
        </Button>
      </Card>

      {status === "saved" ? <Alert tone="success" role="status">{labels.saved}</Alert> : null}
      {status === "error" ? (
        <Alert tone="error" role="alert">
          <p>{labels.error}</p>
          {errors.length > 0 ? (
            <ul className="mt-1 list-disc ps-5 text-xs">
              {errors.map((error) => <li key={error}>{error}</li>)}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      <Button type="button" block disabled={status === "saving"} onClick={submit}>
        {status === "saving" ? labels.saving : labels.save}
      </Button>
    </div>
  );
}
