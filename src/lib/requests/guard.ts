import "server-only";

import { getSession, type SessionContext } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/csrf";
import { forbidden, unauthorized } from "@/lib/api";

/**
 * Shared checks for the hospital request API routes: same origin -> signed in -> hospital role ->
 * Verified organization (FR-ADM-01, FR-VER-03). A GET has no CSRF check (it changes nothing); every
 * other method is checked. Donors, blood banks, organizers, administrators, pending/rejected/suspended
 * hospitals and visitors are all refused.
 */
export type HospitalGuardResult =
  | { session: SessionContext; organizationId: string }
  | { response: Response };

export async function hospitalGuard(request: Request): Promise<HospitalGuardResult> {
  if (request.method !== "GET" && !isSameOrigin(request)) return { response: forbidden() };
  const session = await getSession();
  if (!session) return { response: unauthorized() };
  const org = session.user.organization;
  if (session.user.role !== "hospital" || !org || org.verificationStatus !== "verified") {
    return { response: forbidden() };
  }
  return { session, organizationId: org.id };
}
