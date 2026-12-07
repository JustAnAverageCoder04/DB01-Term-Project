import { query } from "./db";

/**
 * The two time-based rules (BR6 and BR11) cannot be triggers, because they
 * depend on the clock rather than on a write. They are applied here, once per
 * request, before any page reads inventory.
 *
 * BR6   a Ready_for_Issue unit older than 72 hours becomes Needs_Retesting
 * BR11  an expired live unit becomes Discarded, with the reason recorded
 * BR13  a request past its needed_by becomes Expired
 */
export async function refreshTimeBasedRules(): Promise<void> {
  await query("SELECT * FROM refresh_unit_statuses()");
  await query("SELECT expire_requests()");
}
