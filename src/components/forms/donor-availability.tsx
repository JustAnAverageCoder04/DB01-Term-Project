"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui";
import { sendJson } from "./send-json";

/** D-01 - the "Available" checkbox. It takes effect at once (13.10) and goes back if saving fails. */
export function DonorAvailability({
  initial,
  labels,
}: {
  initial: boolean;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const [available, setAvailable] = useState(initial);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  async function change(next: boolean) {
    setAvailable(next);
    setError(false);
    setPending(true);
    const reply = await sendJson("/api/donor/availability", "PATCH", {
      availability: next ? "available" : "not_available",
    });
    setPending(false);
    if (!reply.ok) {
      setAvailable(!next);
      setError(true);
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <Checkbox
        label={labels["donor.home.available"]}
        checked={available}
        disabled={pending}
        onChange={(event) => change(event.target.checked)}
      />
      <p className="mt-1 text-xs text-ink-500">{labels["donor.home.availabilityHint"]}</p>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {labels["donor.home.availabilityError"]}
        </p>
      ) : null}
    </div>
  );
}
