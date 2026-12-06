"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, LinkButton, TextInput } from "@/components/ui";
import { sendJson } from "./send-json";

/**
 * H-05 - the three status actions of the wireframe: "Mark partial", "Fulfilled" and "Cancel"
 * (FR-REQ-03, A-15). Partial asks for the units received so far; Fulfilled asks for a confirmation;
 * Cancel opens the cancel-with-reason block on H-06.
 */
export function RequestActions({
  requestId,
  units,
  unitsReceived,
  labels,
}: {
  requestId: string;
  units: number;
  unitsReceived: number;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<"none" | "partial" | "fulfilled">("none");
  const [received, setReceived] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(body: Record<string, unknown>) {
    setPending(true);
    setError(null);
    const reply = await sendJson(`/api/hospital/requests/${requestId}/status`, "POST", body);
    setPending(false);
    if (reply.ok) {
      setPanel("none");
      setReceived("");
      router.refresh();
      return;
    }
    const first = reply.errors?.[0];
    if (first) {
      setError(
        labels[`hospital.req.error.${first.field}.${first.message}`] ??
          labels[`hospital.req.error.${first.message}`] ??
          labels["hospital.detail.actionError"],
      );
    } else if (reply.status === 409) setError(labels["hospital.req.error.notAllowed"]);
    else setError(labels["hospital.detail.actionError"]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => {
            setError(null);
            setPanel(panel === "partial" ? "none" : "partial");
          }}
        >
          {labels["hospital.detail.markPartial"]}
        </Button>
        <Button
          type="button"
          onClick={() => {
            setError(null);
            setPanel(panel === "fulfilled" ? "none" : "fulfilled");
          }}
        >
          {labels["hospital.detail.markFulfilled"]}
        </Button>
        <LinkButton href={`/hospital/requests/${requestId}/edit#cancel`} variant="secondary">
          {labels["hospital.detail.cancelRequest"]}
        </LinkButton>
      </div>

      {panel === "partial" ? (
        <div className="space-y-3 rounded-2xl border border-ink-200 bg-white p-4">
          <Field
            label={labels["hospital.detail.unitsReceived"]}
            htmlFor="unitsReceived"
            required
            hint={labels["hospital.detail.unitsReceivedHint"]}
            error={error ?? undefined}
          >
            <TextInput
              id="unitsReceived"
              type="number"
              min={Math.max(unitsReceived + 1, 1)}
              max={Math.max(units - 1, 1)}
              inputMode="numeric"
              value={received}
              onChange={(event) => setReceived(event.target.value)}
              invalid={Boolean(error)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={() => send({ action: "partial", unitsReceived: received })}
            >
              {labels["hospital.detail.savePartial"]}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setPanel("none")} disabled={pending}>
              {labels["action.cancel"]}
            </Button>
          </div>
        </div>
      ) : null}

      {panel === "fulfilled" ? (
        <div className="space-y-3 rounded-2xl border border-ink-200 bg-white p-4">
          <Alert tone={error ? "error" : "warning"} role="alert">
            {error ?? labels["hospital.detail.confirmFulfilled"]}
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={pending} onClick={() => send({ action: "fulfilled" })}>
              {labels["hospital.detail.confirmYes"]}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setPanel("none")} disabled={pending}>
              {labels["hospital.detail.keep"]}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
