import { json, serverError } from "@/lib/api";
import { donorGuard } from "@/lib/campaigns/guard";
import { getDonorByUserId } from "@/lib/donor/data";
import { listRelevantRequests, sweepEscalations } from "@/lib/matching/data";

/** GET /api/donor/requests - D-01 (FR-DON-13): relevant Open requests, whether or not the donor was notified. */
export async function GET(request: Request) {
  const guard = await donorGuard(request);
  if ("response" in guard) return guard.response;
  try {
    const donor = await getDonorByUserId(guard.session.user.id);
    if (!donor) return json({ ok: false, error: { code: "not_found" } }, 404);
    await sweepEscalations();
    return json({ ok: true, requests: await listRelevantRequests(donor) });
  } catch (error) {
    console.error("[api/donor/requests GET]", error);
    return serverError();
  }
}
