/**
 * Audit-log viewer rules (Module 16.4 / A-06).
 *
 * Pure filter normalization so `tests/member-2/audit.test.ts` can run in plain
 * Node. The SQL lives in `audit-data.ts`.
 */

export const AUDIT_PAGE_SIZE = 50;

export interface AuditFilter {
  q: string;
  action: string;
  role: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
}

/** Accepts the raw `searchParams` object of the admin audit page. */
export function normalizeAuditFilter(input: Record<string, string | string[] | undefined> | undefined): AuditFilter {
  const one = (value: string | string[] | undefined): string => {
    if (Array.isArray(value)) return value[0]?.trim() ?? "";
    return typeof value === "string" ? value.trim() : "";
  };
  const rawPage = Number.parseInt(one(input?.page), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  return {
    q: one(input?.q),
    action: one(input?.action),
    role: one(input?.role),
    from: one(input?.from),
    to: one(input?.to),
    page,
    pageSize: AUDIT_PAGE_SIZE,
  };
}

/** Dictionary key for an audit action, with a readable fallback. */
export function auditActionKey(action: string): string {
  return `admin.audit.action.${action}`;
}

export function humanizeAuditAction(action: string): string {
  return action.replaceAll("_", " ");
}

/** Only a same-site relative path is used for pagination links. */
export function auditPageHref(filter: AuditFilter, page: number): string {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.action) params.set("action", filter.action);
  if (filter.role) params.set("role", filter.role);
  if (filter.from) params.set("from", filter.from);
  if (filter.to) params.set("to", filter.to);
  if (page > 1) params.set("page", String(page));
  const suffix = params.toString();
  return `/admin/audit${suffix ? `?${suffix}` : ""}`;
}
