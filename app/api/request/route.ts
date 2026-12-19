import { createSupabaseServiceClient } from "@/lib/supabase/server";
const attempts = new Map<string, number[]>();
export async function POST(req: Request) {
  const fail = (error: string, status = 400) =>
    Response.json({ error }, { status });
  const ip =
    req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
  const now = Date.now();
  for (const [key, list] of attempts)
    if (list.every((t) => now - t > 600000)) attempts.delete(key);
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 600000);
  if (recent.length >= 5) return fail("Please try again in ten minutes.", 429);
  attempts.set(ip, [...recent, now]);
  const body = await req.json().catch(() => null);
  if (!body || body.website || body.consent !== "on")
    return fail("Please confirm consent.");
  const field = (key: string) =>
    typeof body[key] === "string" ? body[key].trim() : "";
  const guest_name = field("name"),
    guest_contact = field("contact"),
    notes = field("notes"),
    preferred_time = field("time"),
    budget = field("budget"),
    service_id = field("service");
  if (
    !guest_name ||
    guest_name.length > 120 ||
    guest_contact.length > 180 ||
    !(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest_contact) ||
      (/^\+?[\d ()-]+$/.test(guest_contact) &&
        /^\d{7,15}$/.test(guest_contact.replace(/\D/g, "")))
    ) ||
    !notes ||
    notes.length > 800 ||
    preferred_time.length > 180 ||
    budget.length > 120
  )
    return fail(
      "Enter your name, a valid email or phone number and request details.",
    );
  const db = createSupabaseServiceClient();
  if (!db) return fail("Requests are temporarily unavailable.", 503);
  if (
    !(
      await db
        .from("services")
        .select("id")
        .eq("id", service_id)
        .eq("active", true)
        .single()
    ).data
  )
    return fail("Please select an available service.");
  const { error } = await db
    .from("service_requests")
    .insert({
      guest_name,
      guest_contact,
      notes,
      preferred_time,
      budget,
      service_id,
    });
  return error
    ? fail("Could not send your request. Please try again.", 503)
    : Response.json({ ok: true });
}
