"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, SelectInput, TextInput } from "@/components/ui";

/**
 * B-06 offer action - 12.1, 12.2, 12.3, 12.4.
 *
 * A bank offers units against one request and may reserve them from one of its
 * batches (default 6-hour hold). Withdrawing releases the hold.
 */

export interface OfferBatchOption {
  id: string;
  label: string;
  available: number;
}

export interface MyOfferView {
  id: string;
  text: string;
}

export interface OfferLabels {
  action: string;
  units: string;
  reserveHint: string;
  batch: string;
  noBatch: string;
  reserveUnits: string;
  submit: string;
  working: string;
  cancel: string;
  withdraw: string;
  withdrawing: string;
  errors: Record<string, string>;
  errorGeneric: string;
}

interface ApiFieldError {
  field: string;
  message: string;
}

export function OfferRequest({
  requestId,
  maxUnits,
  batches,
  offer,
  labels,
}: {
  requestId: string;
  maxUnits: number;
  batches: OfferBatchOption[];
  offer: MyOfferView | null;
  labels: OfferLabels;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState<string | null>(null);
  const submitting = useRef(false);

  async function post(url: string, body?: unknown) {
    if (submitting.current) return;
    submitting.current = true;
    setTopError(null);
    setErrors({});
    setPending(true);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await response.json()) as {
        ok?: boolean;
        errors?: ApiFieldError[];
        error?: { code?: string };
      };

      if (data.ok) {
        setOpen(false);
        router.refresh();
        return;
      }

      if (data.errors?.length) {
        const mapped: Record<string, string> = {};
        for (const error of data.errors) {
          mapped[error.field] = labels.errors[error.message] ?? labels.errorGeneric;
        }
        setErrors(mapped);
        return;
      }

      setTopError(labels.errorGeneric);
    } catch {
      setTopError(labels.errorGeneric);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const batchId = String(formData.get("batchId") ?? "");
    void post(`/api/bank/requests/${requestId}/offers`, {
      units: String(formData.get("units") ?? ""),
      batchId,
      reserveUnits: batchId ? String(formData.get("reserveUnits") ?? "") : "0",
    });
  }

  if (offer) {
    return (
      <div
        data-offer-id={offer.id}
        className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2"
      >
        <p className="text-xs font-semibold text-ok-700">{offer.text}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => void post(`/api/bank/offers/${offer.id}/withdraw`)}
        >
          {pending ? labels.withdrawing : labels.withdraw}
        </Button>
      </div>
    );
  }

  if (maxUnits <= 0) return null;

  if (!open) {
    return (
      <div className="mt-2 border-t border-ink-100 pt-2">
        <Button type="button" size="sm" onClick={() => setOpen(true)}>
          {labels.action}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2 space-y-3 border-t border-ink-100 pt-3"
      noValidate
    >
      {topError ? (
        <Alert tone="error" role="alert">
          {topError}
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-28">
          <Field label={labels.units} htmlFor="units" error={errors.units}>
            <TextInput
              id="units"
              name="units"
              type="number"
              inputMode="numeric"
              min={1}
              max={maxUnits}
              step={1}
              defaultValue=""
              invalid={Boolean(errors.units)}
              required
            />
          </Field>
        </div>

        <div className="min-w-48">
          <Field label={labels.batch} htmlFor="batchId" error={errors.batchId}>
            <SelectInput id="batchId" name="batchId" defaultValue="">
              <option value="">{labels.noBatch}</option>
              {batches.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.label}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>

        <div className="w-32">
          <Field label={labels.reserveUnits} htmlFor="reserveUnits" error={errors.reserveUnits}>
            <TextInput
              id="reserveUnits"
              name="reserveUnits"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              defaultValue=""
              invalid={Boolean(errors.reserveUnits)}
            />
          </Field>
        </div>
      </div>

      <p className="text-xs text-ink-500">{labels.reserveHint}</p>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? labels.working : labels.submit}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setErrors({});
            setTopError(null);
          }}
          disabled={pending}
        >
          {labels.cancel}
        </Button>
      </div>
    </form>
  );
}
