import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

/**
 * The small design system used by every screen. Plain functions, no client
 * JavaScript: the server renders them to HTML.
 */

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral";

/** Maps a database status value to a colour, so one status looks the same everywhere. */
export function statusTone(status: string): Tone {
  switch (status) {
    case "Ready_for_Issue":
    case "Fulfilled":
    case "Compatible":
    case "Completed":
    case "Eligible":
      return "ok";
    case "Needs_Testing":
    case "Needs_Retesting":
    case "Pending":
    case "Partially Fulfilled":
    case "Urgent":
    case "Temporarily Deferred":
    case "Scheduled":
      return "warn";
    case "Quarantined":
    case "Expired":
    case "Emergency":
    case "Reactive":
    case "Incompatible":
    case "Permanently Deferred":
    case "Rejected":
      return "danger";
    case "Issued":
    case "Crossmatched":
    case "Received":
      return "info";
    default:
      return "neutral";
  }
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  const map: Record<Tone, string> = {
    ok: "badge badge-ok",
    warn: "badge badge-warn",
    danger: "badge badge-danger",
    info: "badge badge-info",
    neutral: "badge badge-neutral",
  };
  return <span className={map[tone]}>{children}</span>;
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={statusTone(status)}>{label ?? status.replace(/_/g, " ")}</Badge>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`.trim()}>{children}</div>;
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4">
      <div>
        <h2 className="text-base font-bold text-ink-950">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-ink-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="screen-title">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-3xl text-sm text-ink-500">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card card-pad">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink-950">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-500">{hint}</p> : null}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  required,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required ? <span className="text-brand-600"> *</span> : null}
      </label>
      {children}
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-10 text-center">
      <p className="text-base font-semibold text-ink-900">{title}</p>
      {description ? <p className="max-w-md text-sm text-ink-500">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ShellButton({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "md" | "sm" }) {
  const classes = ["btn", `btn-${variant}`, size === "sm" ? "btn-sm" : "", className].filter(Boolean).join(" ");
  return <button {...props} className={classes} />;
}

export function ShellLink({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "md" | "sm" }) {
  const classes = ["btn", `btn-${variant}`, size === "sm" ? "btn-sm" : "", className].filter(Boolean).join(" ");
  return <a {...props} className={classes} />;
}

/** A red/amber banner used for form errors coming back from a server action. */
export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800" role="alert">
      <span className="font-semibold">Refused by the database: </span>
      {message}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-ink-200 bg-ink-50 px-4 py-3 text-sm text-ink-700">{children}</div>
  );
}
