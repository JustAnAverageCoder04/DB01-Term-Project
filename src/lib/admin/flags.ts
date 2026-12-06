/**
 * User flags and administrator content-hiding rules (Module 16.3 / A-05).
 *
 * Pure so `tests/member-2/flags.test.ts` can cover the form rules. The SQL and
 * the admin actions live in `flags-data.ts`.
 */

export const FLAG_ENTITY_TYPES = ["request", "campaign", "organization"] as const;
export type FlagEntityType = (typeof FLAG_ENTITY_TYPES)[number];

export const FLAG_ACTIONS = ["hide", "dismiss"] as const;
export type FlagAction = (typeof FLAG_ACTIONS)[number];

export interface FlagError {
  field: string;
  message: string;
}

export function isFlagEntityType(value: unknown): value is FlagEntityType {
  return typeof value === "string" && (FLAG_ENTITY_TYPES as readonly string[]).includes(value);
}

export function isFlagAction(value: unknown): value is FlagAction {
  return typeof value === "string" && (FLAG_ACTIONS as readonly string[]).includes(value);
}

/** A user reporting a request, campaign or organization. */
export function validateFlagInput(input: unknown): {
  ok: boolean;
  errors: FlagError[];
  values: { entityType: string; entityId: string; reason: string };
} {
  const body = (input ?? {}) as Record<string, unknown>;
  const errors: FlagError[] = [];
  const entityType = typeof body.entityType === "string" ? body.entityType.trim() : "";
  const entityId = typeof body.entityId === "string" ? body.entityId.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!isFlagEntityType(entityType)) errors.push({ field: "entityType", message: "invalid" });
  if (!entityId) errors.push({ field: "entityId", message: "required" });
  if (reason.length < 3 || reason.length > 500) errors.push({ field: "reason", message: "invalid" });

  return { ok: errors.length === 0, errors, values: { entityType, entityId, reason } };
}

/** An administrator hiding the flagged content or dismissing the flag. */
export function validateFlagResolution(input: unknown): {
  ok: boolean;
  errors: FlagError[];
  values: { flagId: string; action: string; reason: string };
} {
  const body = (input ?? {}) as Record<string, unknown>;
  const errors: FlagError[] = [];
  const flagId = typeof body.flagId === "string" ? body.flagId.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!flagId) errors.push({ field: "flagId", message: "required" });
  if (!isFlagAction(action)) errors.push({ field: "action", message: "invalid" });
  // Hiding content is destructive, so it always needs a reason. Dismissing does not.
  if (action === "hide" && reason.length < 3) errors.push({ field: "reason", message: "required" });

  return { ok: errors.length === 0, errors, values: { flagId, action, reason } };
}

/** The flag row is open and can be reviewed. */
export function isOpenFlag(status: unknown): boolean {
  return status === "open";
}

/** Human-readable entity type key, used by the dictionary. */
export function flagEntityLabelKey(entityType: FlagEntityType): string {
  if (entityType === "request") return "admin.flags.entityRequest";
  if (entityType === "campaign") return "admin.flags.entityCampaign";
  return "admin.flags.entityOrganization";
}
