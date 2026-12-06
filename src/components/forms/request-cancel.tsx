"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Field, TextArea } from "@/components/ui";
import { sendJson } from "./send-json";

/**
 * H-06 - "Cancel this request" block (FR-REQ-03, 10.7): a reason is required, then the hospital confirms.
 * The donors and blood banks that were notified or responded are told by the server.
 */
export function RequestCancel({
  requestId,
  labels,
}: {
  requestId: string;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setPending(true);
    setError(null);
    const reply = await sendJson(`/api/hospital/requests/${requestId}/status`, "POST", {
      action: "cancel",
      reason,
    });
    setPending(false);
    if (reply.ok) {
      router.push(reply.redirect ?? `/hospital/requests/${requestId}`);
      router.refresh();
      return;
    }
    setConfirming(false);
    const first = reply.errors?.[0];
    if (first) {
      setError(
        labels[`hospital.req.error.${first.field}.${first.message}`] ??
          labels[`hospital.req.error.${first.message}`] ??
          labels["hospital.req.errorGeneric"],
      );
    } else if (reply.status === 409) setError(labels["hospital.req.error.notAllowed"]);
    else setError(labels["hospital.req.errorGeneric"]);
  }

  return (
    <Card className="card-pad space-y-4 border-red-200" >
      <h2 id="cancel" className="text-lg font-semibold text-red-700">
        {labels["hospital.edit.cancelSection"]}
      </h2>
      <Field label={labels["hospital.edit.cancelReason"]} htmlFor="cancelReason" required error={error ?? undefined}>
        <TextArea
          id="cancelReason"
          name="cancelReason"
          maxLength={300}
          value={reason}
          placeholder={labels["hospital.edit.cancelPlaceholder"]}
          onChange={(event) => setReason(event.target.value)}
          invalid={Boolean(error)}
        />
      </Field>

      {confirming ? (
        <div className="space-y-2">
          <Alert tone="warning" role="alert">
            {labels["hospital.edit.cancelConfirm"]}
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="danger" onClick={cancel} disabled={pending}>
              {pending ? labels["hospital.edit.cancelling"] : labels["hospital.edit.cancelYes"]}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirming(false)} disabled={pending}>
              {labels["hospital.edit.cancelKeep"]}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="danger" onClick={() => setConfirming(true)}>
          {labels["hospital.edit.cancelRequest"]}
        </Button>
      )}
    </Card>
  );
}
