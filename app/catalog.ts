import { createSupabaseServiceClient } from "@/lib/supabase/server";
export async function catalog() {
  const result = await createSupabaseServiceClient()
    ?.from("services")
    .select("id,title,description")
    .eq("active", true)
    .order("title");
  return result?.data;
}
