"use client";

import { useState } from "react";
import { Alert, Button, TextArea } from "@/components/ui";

export interface FlagButtonLabels {
  report: string;
  title: string;
  hint: string;
  placeholder: string;
  submit: string;
  cancel: string;
  success: string;
  error: string;
  already: string;
  unavailable: string;
  notVisible: string;
  notFound: string;
}

/** A-05: any signed-in user reports a campaign, request or organization. */
export function FlagButton({
  entityType,
  entityId,
  labels,
}: {
  entityType: "request" | "campaign" | "organization";
  entityId: string;
  labels: FlagButtonLabels;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setMessage(null);
    if (reason.trim().length < 3) {
      setError(labels.hint);
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, entityId, reason: reason.trim() }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: { code?: string } };
      if (!data.ok) {
        const code = data.error?.code;
        if (code === "already_flagged") setError(labels.already);
        else if (code === "request_module_unavailable") setError(labels.unavailable);
        else if (code === "not_visible") setError(labels.notVisible);
        else if (code === "not_found") setError(labels.notFound);
        else setError(labels.error);
        return;
      }
      setReason("");
      setMessage(labels.success);
      setOpen(false);
    } catch {
      setError(labels.error);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {!open ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
          {labels.report}
        </Button>
      ) : (
        <div className="max-w-md rounded-2xl border border-ink-200 bg-white p-4 shadow-pop">
          <p className="text-sm font-bold text-ink-950">{labels.title}</p>
          <p className="mt-0.5 text-xs text-ink-500">{labels.hint}</p>
          <TextArea
            className="mt-2"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={labels.placeholder}
            aria-label={labels.placeholder}
          />
          {error ? <Alert tone="error" role="alert">{error}</Alert> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="danger" disabled={pending} onClick={submit}>
              {pending ? labels.submit : labels.submit}
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
              {labels.cancel}
            </Button>
          </div>
        </div>
      )}
      {message ? <Alert tone="success" role="status">{message}</Alert> : null}
    </div>
  );
}
