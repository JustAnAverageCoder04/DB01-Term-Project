import { json, serverError } from "@/lib/api";
import { isUuid } from "@/lib/requests/rules";
import { donorGuard } from "@/lib/campaigns/guard";
import { getDonorByUserId } from "@/lib/donor/data";
import { getDonorRequest } from "@/lib/matching/data";

/** GET /api/donor/requests/[id] - D-02. No hospital contact details are ever returned (FR-DON-12). */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await donorGuard(request);
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ ok: false, error: { code: "not_found" } }, 404);
  try {
    const donor = await getDonorByUserId(guard.session.user.id);
    if (!donor) return json({ ok: false, error: { code: "not_found" } }, 404);
    const view = await getDonorRequest(donor, id);
    if (!view) return json({ ok: false, error: { code: "not_found" } }, 404);
    return json({ ok: true, request: view });
  } catch (error) {
    console.error("[api/donor/requests/[id] GET]", error);
    return serverError();
  }
}
