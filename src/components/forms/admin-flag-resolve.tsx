"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, TextArea } from "@/components/ui";

export interface FlagResolveLabels {
  hide: string;
  dismiss: string;
  reasonPlaceholder: string;
  reasonRequired: string;
  resolvedHidden: string;
  resolvedDismissed: string;
  already: string;
  notHideable: string;
  requestUnavailable: string;
  error: string;
  working: string;
}

/** A-05: hide/cancel the flagged content or dismiss the report. */
export function AdminFlagResolve({ flagId, labels }: { flagId: string; labels: FlagResolveLabels }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<"hide" | "dismiss" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(action: "hide" | "dismiss") {
    setError(null);
    setMessage(null);

    if (action === "hide" && reason.trim().length < 3) {
      setError(labels.reasonRequired);
      return;
    }

    setPending(action);
    try {
      const response = await fetch("/api/admin/flags/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flagId, action, reason: reason.trim() }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: { code?: string } };
      if (!data.ok) {
        const code = data.error?.code;
        if (code === "already_resolved") setError(labels.already);
        else if (code === "not_hideable") setError(labels.notHideable);
        else if (code === "request_module_unavailable") setError(labels.requestUnavailable);
        else setError(labels.error);
        return;
      }
      setReason("");
      setMessage(action === "hide" ? labels.resolvedHidden : labels.resolvedDismissed);
      router.refresh();
    } catch {
      setError(labels.error);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t border-ink-100 pt-3">
      <TextArea
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder={labels.reasonPlaceholder}
        aria-label={labels.reasonPlaceholder}
        rows={2}
      />
      {message ? <Alert tone="success" role="status">{message}</Alert> : null}
      {error ? <Alert tone="error" role="alert">{error}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="danger" disabled={pending !== null} onClick={() => submit("hide")}>
          {pending === "hide" ? labels.working : labels.hide}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={pending !== null} onClick={() => submit("dismiss")}>
          {pending === "dismiss" ? labels.working : labels.dismiss}
        </Button>
      </div>
    </div>
  );
}
