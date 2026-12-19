import { requireProfileFromBearer } from "@/lib/supabase/server";
export async function GET(req: Request) {
  const result = await requireProfileFromBearer(req);
  return Response.json(result.profile ?? null, {
    status: result.profile ? 200 : result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
