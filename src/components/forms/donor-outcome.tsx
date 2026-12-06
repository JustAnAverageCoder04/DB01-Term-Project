"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { sendJson } from "./send-json";

/**
 * H-05 - the outcome buttons of one willing donor: "Contacted", "Donation completed", "Did not donate".
 * The chosen outcome is highlighted; choosing another replaces it.
 */
const OUTCOMES = [
  { value: "contacted", key: "hospital.detail.contacted" },
  { value: "donated", key: "hospital.detail.donated" },
  { value: "did_not_donate", key: "hospital.detail.didNotDonate" },
] as const;

export function DonorOutcome({
  requestId,
  donorId,
  current,
  labels,
}: {
  requestId: string;
  donorId: string;
  current: string | null;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(current);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function choose(outcome: string) {
    setPending(true);
    setError(false);
    const reply = await sendJson(`/api/hospital/requests/${requestId}/outcome`, "POST", { donorId, outcome });
    setPending(false);
    if (reply.ok) {
      setSelected(outcome);
      router.refresh();
    } else setError(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {OUTCOMES.map((outcome) => (
        <Button
          key={outcome.value}
          type="button"
          size="sm"
          variant={selected === outcome.value ? "primary" : "secondary"}
          aria-pressed={selected === outcome.value}
          disabled={pending}
          onClick={() => choose(outcome.value)}
        >
          {labels[outcome.key]}
        </Button>
      ))}
      {error ? (
        <span className="text-sm text-red-700" role="alert">
          {labels["hospital.detail.actionError"]}
        </span>
      ) : null}
    </div>
  );
}
