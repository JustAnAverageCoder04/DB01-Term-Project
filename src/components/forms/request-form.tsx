"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Field, LinkButton, SelectInput, TextArea, TextInput } from "@/components/ui";
import { sendJson, type ApiFieldError } from "./send-json";

/**
 * H-03 - Create blood request, and H-06 - Edit request (FR-REQ-01, FR-REQ-08, FR-REQ-10).
 *
 * Field order follows the wireframes: Blood group, Component, Units, Urgency (Critical / Urgent /
 * Planned buttons), Needed by, Delivery date, Contact person, Contact phone, Collection blood bank
 * (optional), the "do not enter patient names" note, then Submit and Cancel. H-06 repeats the editable
 * fields (Quantity, Urgency, Needed by, Delivery date) and adds the optional change reason.
 * Every message arrives already translated in `labels` (NFR-LOC-01).
 */

export interface RequestFormInitial {
  bloodGroup: string;
  component: string;
  units: string;
  urgency: string;
  neededBy: string;
  deliveryDate: string;
  contactPerson: string;
  contactPhone: string;
  collectionBankId: string;
}

const URGENCIES = [
  { value: "Critical", key: "hospital.req.critical" },
  { value: "Urgent", key: "hospital.req.urgent" },
  { value: "Planned", key: "hospital.req.planned" },
] as const;

/** Field message: "<field>.<code>" first, then the generic "<code>", then the generic sentence. */
function messages(
  errors: ApiFieldError[] | undefined,
  labels: Record<string, string>,
): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const error of errors ?? []) {
    mapped[error.field] =
      labels[`hospital.req.error.${error.field}.${error.message}`] ??
      labels[`hospital.req.error.${error.message}`] ??
      labels["hospital.req.errorGeneric"];
  }
  return mapped;
}

export function RequestForm({
  labels,
  groups,
  components,
  banks,
  minDate,
  minDateTime,
  mode = "create",
  requestId,
  initial,
}: {
  labels: Record<string, string>;
  groups: { value: string; label: string }[];
  components: { value: string; label: string }[];
  banks: { value: string; label: string }[];
  /** Today in Karachi (YYYY-MM-DD): the earliest allowed delivery date. */
  minDate: string;
  /** Now in Karachi (YYYY-MM-DDTHH:MM): the earliest allowed needed-by time. */
  minDateTime: string;
  mode?: "create" | "edit";
  requestId?: string;
  initial?: Partial<RequestFormInitial>;
}) {
  const router = useRouter();
  const isEdit = mode === "edit" && Boolean(requestId);
  const [urgency, setUrgency] = useState(initial?.urgency ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setErrors({});
    setTop(null);
    setNotice(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "");
    const body = isEdit
      ? {
          units: get("units"),
          urgency,
          neededBy: get("neededBy"),
          deliveryDate: get("deliveryDate"),
          reason: get("reason"),
        }
      : {
          bloodGroup: get("bloodGroup"),
          component: get("component"),
          units: get("units"),
          urgency,
          neededBy: get("neededBy"),
          deliveryDate: get("deliveryDate"),
          contactPerson: get("contactPerson"),
          contactPhone: get("contactPhone"),
          collectionBankId: get("collectionBankId"),
        };

    const reply = await sendJson(
      isEdit ? `/api/hospital/requests/${requestId}` : "/api/hospital/requests",
      isEdit ? "PATCH" : "POST",
      body,
    );

    if (reply.ok) {
      if (isEdit && reply.data.changed === 0) setNotice(labels["hospital.edit.noChanges"]);
      router.push(reply.redirect ?? "/hospital/requests");
      router.refresh();
    } else if (reply.errors?.length) {
      setErrors(messages(reply.errors, labels));
    } else if (reply.status === 409) {
      setTop(labels["hospital.req.error.notAllowed"]);
    } else {
      setTop(labels["hospital.req.errorGeneric"]);
    }
    busy.current = false;
    setPending(false);
  }

  return (
    <Card className="card-pad">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {!isEdit ? (
          <h2 className="text-lg font-semibold text-ink-900">{labels["hospital.req.details"]}</h2>
        ) : null}

        {top ? (
          <Alert tone="error" role="alert">
            {top}
          </Alert>
        ) : null}
        {notice ? <Alert tone="info">{notice}</Alert> : null}

        {!isEdit ? (
          <>
            <Field label={labels["field.bloodGroup"]} htmlFor="bloodGroup" required error={errors.bloodGroup}>
              <SelectInput
                id="bloodGroup"
                name="bloodGroup"
                defaultValue={initial?.bloodGroup ?? ""}
                invalid={Boolean(errors.bloodGroup)}
              >
                <option value="" disabled>
                  {labels["field.bloodGroup"]}
                </option>
                {groups.map((group) => (
                  <option key={group.value} value={group.value}>
                    {group.label}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <Field label={labels["field.component"]} htmlFor="component" required error={errors.component}>
              <SelectInput
                id="component"
                name="component"
                defaultValue={initial?.component ?? ""}
                invalid={Boolean(errors.component)}
              >
                <option value="" disabled>
                  {labels["field.component"]}
                </option>
                {components.map((component) => (
                  <option key={component.value} value={component.value}>
                    {component.label}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </>
        ) : null}

        <Field
          label={isEdit ? labels["hospital.edit.quantity"] : labels["field.units"]}
          htmlFor="units"
          required
          error={errors.units}
        >
          <TextInput
            id="units"
            name="units"
            type="number"
            min={1}
            max={100}
            inputMode="numeric"
            defaultValue={initial?.units ?? ""}
            invalid={Boolean(errors.units)}
          />
        </Field>

        <div>
          <span className="label" id="urgency-label">
            {labels["hospital.req.urgency"]}
            <span className="text-wasl-600"> *</span>
          </span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="urgency-label">
            {URGENCIES.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                role="radio"
                aria-checked={urgency === option.value}
                variant={urgency === option.value ? "primary" : "secondary"}
                onClick={() => setUrgency(option.value)}
              >
                {labels[option.key]}
              </Button>
            ))}
          </div>
          {errors.urgency ? (
            <p className="error-text" role="alert">
              {errors.urgency}
            </p>
          ) : null}
        </div>

        <Field label={labels["hospital.req.neededBy"]} htmlFor="neededBy" required error={errors.neededBy}>
          <TextInput
            id="neededBy"
            name="neededBy"
            type="datetime-local"
            min={minDateTime}
            defaultValue={initial?.neededBy ?? ""}
            invalid={Boolean(errors.neededBy)}
          />
        </Field>

        <Field
          label={labels["hospital.req.deliveryDate"]}
          htmlFor="deliveryDate"
          required
          error={errors.deliveryDate}
          hint={isEdit ? labels["hospital.edit.deliveryHint"] : labels["hospital.req.deliveryHint"]}
        >
          <TextInput
            id="deliveryDate"
            name="deliveryDate"
            type="date"
            min={minDate}
            defaultValue={initial?.deliveryDate ?? ""}
            invalid={Boolean(errors.deliveryDate)}
          />
        </Field>

        {!isEdit ? (
          <>
            <Field
              label={labels["hospital.req.contactPerson"]}
              htmlFor="contactPerson"
              required
              error={errors.contactPerson}
            >
              <TextInput
                id="contactPerson"
                name="contactPerson"
                maxLength={100}
                autoComplete="off"
                defaultValue={initial?.contactPerson ?? ""}
                invalid={Boolean(errors.contactPerson)}
              />
            </Field>

            <Field
              label={labels["hospital.req.contactPhone"]}
              htmlFor="contactPhone"
              required
              error={errors.contactPhone}
            >
              <TextInput
                id="contactPhone"
                name="contactPhone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                autoComplete="off"
                defaultValue={initial?.contactPhone ?? ""}
                invalid={Boolean(errors.contactPhone)}
              />
            </Field>

            <Field
              label={labels["hospital.req.collectionBankOptional"]}
              htmlFor="collectionBankId"
              error={errors.collectionBankId}
            >
              <SelectInput
                id="collectionBankId"
                name="collectionBankId"
                defaultValue={initial?.collectionBankId ?? ""}
                invalid={Boolean(errors.collectionBankId)}
              >
                <option value="">{labels["hospital.req.selectBank"]}</option>
                {banks.map((bank) => (
                  <option key={bank.value} value={bank.value}>
                    {bank.label}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <p className="text-sm text-ink-500">{labels["hospital.req.noPatientNote"]}</p>
          </>
        ) : (
          <Field label={labels["hospital.edit.changeReason"]} htmlFor="reason" error={errors.reason}>
            <TextArea
              id="reason"
              name="reason"
              maxLength={300}
              placeholder={labels["hospital.edit.changeReasonPlaceholder"]}
              invalid={Boolean(errors.reason)}
            />
          </Field>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" disabled={pending}>
            {isEdit
              ? pending
                ? labels["hospital.edit.saving"]
                : labels["hospital.edit.save"]
              : pending
                ? labels["hospital.req.submitting"]
                : labels["hospital.req.submit"]}
          </Button>
          <LinkButton
            href={isEdit ? `/hospital/requests/${requestId}` : "/hospital/requests"}
            variant="secondary"
          >
            {isEdit ? labels["action.back"] : labels["action.cancel"]}
          </LinkButton>
        </div>
      </form>
    </Card>
  );
}
