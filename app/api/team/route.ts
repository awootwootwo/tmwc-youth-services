import { requireProfileFromBearer } from "@/lib/supabase/server";
import { statuses } from "../../statuses";

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error = "Could not save changes.", status = 400) =>
  reply({ error }, status);

export async function GET(request: Request) {
  const auth = await requireProfileFromBearer(request);
  if ("error" in auth) return fail(auth.error!, auth.status);
  const { service: db, profile } = auth;
  const admin = profile.role === "admin";
  let query = db
    .from("service_requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (!admin) query = query.eq("assigned_staff_id", profile.id);
  const [requests, services, people] = await Promise.all([
    query,
    db.from("services").select("*").order("title"),
    admin ? db.from("profiles").select("*") : { data: [], error: null },
  ]);
  if (requests.error || services.error || people.error)
    return fail("Unable to load the inbox.", 503);
  return reply({
    profile,
    requests: requests.data,
    services: services.data,
    people: people.data,
  });
}

export async function POST(request: Request) {
  const auth = await requireProfileFromBearer(request);
  if ("error" in auth) return fail(auth.error!, auth.status);
  const { service: db, profile } = auth;
  const body = await request.json().catch(() => null);
  if (!body) return fail();
  const {
    action,
    id,
    status,
    title,
    description,
    active,
    staff,
    email,
    password,
    name,
  } = body;
  const admin = profile.role === "admin";
  const ok = () => reply({ ok: true });
  if (action === "status" && Object.hasOwn(statuses, status)) {
    let q = db.from("service_requests").update({ status }).eq("id", id);
    if (!admin) q = q.eq("assigned_staff_id", profile.id);
    return (await q.select("id").single()).data
      ? ok()
      : fail("Request unavailable.", 403);
  }
  if (!admin) return fail("Admin access required.", 403);
  if (action === "assign") {
    if (
      staff &&
      !(
        await db
          .from("profiles")
          .select("id")
          .eq("role", "staff")
          .eq("id", staff)
          .single()
      ).data
    )
      return fail();
    return (
      await db
        .from("service_requests")
        .update({ assigned_staff_id: staff || null })
        .eq("id", id)
        .select("id")
        .single()
    ).data
      ? ok()
      : fail();
  }
  if (action === "service") {
    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof description !== "string" ||
      !description.trim()
    )
      return fail();
    const row = {
      title: title.trim(),
      description: description.trim(),
      active: active === true,
    };
    const table = db.from("services");
    return (
      await (id ? table.update(row).eq("id", id) : table.insert(row))
        .select("id")
        .single()
    ).data
      ? ok()
      : fail();
  }
  if (action === "remove") {
    return (
      await db.from("services").delete().eq("id", id).select("id").single()
    ).data
      ? ok()
      : fail("This service has requests. Uncheck Published to hide it.");
  }
  if (action === "revoke") {
    return (
      await db
        .from("profiles")
        .delete()
        .eq("id", id)
        .eq("role", "staff")
        .select("id")
        .single()
    ).data
      ? ok()
      : fail();
  }
  if (
    action === "staff" &&
    typeof password === "string" &&
    password.length >= 12 &&
    typeof email === "string" &&
    typeof name === "string" &&
    name.trim() &&
    name.length <= 120
  ) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error?.code === "email_exists" || error?.code === "user_already_exists")
      return fail(
        "This email is already registered. Revoking access keeps the original login.",
      );
    if (error || !data.user)
      return fail("Check the email and password or use a different email.");
    const result = await db.from("profiles").insert({
      id: data.user.id,
      email,
      display_name: name.trim(),
      role: "staff",
    });
    if (result.error) {
      await db.auth.admin.deleteUser(data.user.id);
      return fail();
    }
    return ok();
  }
  return fail();
}
