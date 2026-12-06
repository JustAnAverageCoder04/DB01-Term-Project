"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, TextInput } from "@/components/ui";
import { fieldMessages, sendJson } from "./send-json";

/**
 * B-07 - record a donation at a blood bank (FR-DON-04).
 * The donor is identified by their registered mobile number; only the fact that a
 * donation took place and the date are stored.
 */
export function RecordDonationForm({
  labels,
  maxDate,
}: {
  labels: Record<string, string>;
  maxDate: string;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setErrors({});
    setMessage(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const reply = await sendJson("/api/bank/donations", "POST", {
      donorPhone: String(form.get("donorPhone") ?? ""),
      donatedOn: String(form.get("donatedOn") ?? ""),
    });

    if (reply.ok) {
      setMessage({ tone: "success", text: labels["bank.record.saved"] });
      event.currentTarget.reset();
      router.refresh();
    } else if (reply.errors?.length) {
      setErrors(fieldMessages(reply.errors, labels, labels["bank.record.error.generic"]));
    } else {
      setMessage({ tone: "error", text: labels["bank.record.error.generic"] });
    }
    busy.current = false;
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {message ? (
        <Alert tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </Alert>
      ) : null}

      <Field
        label={labels["bank.record.donorPhone"]}
        htmlFor="donorPhone"
        required
        error={errors.donorPhone}
        hint={labels["bank.record.phoneHint"]}
      >
        <TextInput
          id="donorPhone"
          name="donorPhone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          invalid={Boolean(errors.donorPhone)}
          required
        />
      </Field>

      <Field label={labels["field.date"]} htmlFor="donatedOn" required error={errors.donatedOn}>
        <TextInput
          id="donatedOn"
          name="donatedOn"
          type="date"
          max={maxDate}
          defaultValue={maxDate}
          invalid={Boolean(errors.donatedOn)}
          required
        />
      </Field>

      <p className="text-sm text-ink-500">{labels["bank.record.note"]}</p>

      <Button type="submit" block disabled={pending}>
        {pending ? labels["action.saving"] : labels["action.save"]}
      </Button>
    </form>
  );
}
