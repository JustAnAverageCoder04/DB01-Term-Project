"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@/components/ui";
import { sendJson } from "./send-json";

/**
 * D-02 - "I'm willing" / "Decline" / "Withdraw" (FR-NOT-01). Which buttons show depends on the donor's
 * current response; the server decides what is actually allowed and answers 409 otherwise.
 */
export function DonorResponse({
  requestId,
  current,
  open,
  labels,
}: {
  requestId: string;
  current: "willing" | "declined" | "withdrawn" | null;
  open: boolean;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function send(action: "willing" | "declined" | "withdraw") {
    setPending(true);
    setMessage(null);
    const reply = await sendJson(`/api/donor/requests/${requestId}/respond`, "POST", { action });
    setPending(false);
    if (reply.ok) {
      const state = action === "withdraw" ? "withdrawn" : action;
      setMessage({ tone: "success", text: labels[`donor.request.saved.${state}`] });
      router.refresh();
      return;
    }
    const code = (reply.data.error as { code?: string } | undefined)?.code;
    setMessage({
      tone: "error",
      text:
        code === "closed"
          ? labels["donor.request.error.closed"]
          : reply.status === 409
            ? labels["donor.request.error.notAllowed"]
            : labels["donor.request.error.generic"],
    });
  }

  if (!open) return null;
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        {current !== "willing" ? (
          <Button type="button" onClick={() => send("willing")} disabled={pending}>
            {labels["donor.request.willing"]}
          </Button>
        ) : null}
        {current === null || current === "withdrawn" ? (
          <Button type="button" variant="secondary" onClick={() => send("declined")} disabled={pending}>
            {labels["donor.request.decline"]}
          </Button>
        ) : null}
        {current === "willing" ? (
          <Button type="button" variant="secondary" onClick={() => send("withdraw")} disabled={pending}>
            {labels["donor.request.withdraw"]}
          </Button>
        ) : null}
      </div>
      {message ? (
        <Alert tone={message.tone === "success" ? "success" : "error"} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </Alert>
      ) : null}
    </div>
  );
}
