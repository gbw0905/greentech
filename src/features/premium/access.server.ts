import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { CALCULATOR_OWNER_EMAIL, PRO_MEMBER_EMAILS, isProActive } from "./pro-status.ts";

/** Shared policy for authenticated server functions and the embedded workspace. */
export async function premiumStatusForEmail(
  supabase: SupabaseClient<Database>,
  userEmail: string | undefined,
  request: Request,
) {
  const email = (userEmail ?? "").toLowerCase();
  if (!email) return { premium: false, canEdit: false };
  if (email === CALCULATOR_OWNER_EMAIL) return { premium: true, canEdit: true };
  if (PRO_MEMBER_EMAILS.has(email)) return { premium: true, canEdit: false };
  if (
    process.env["NODE_ENV"] === "development" &&
    email === "demo@globalbioenergywatch.org" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)
  ) {
    return { premium: true, canEdit: false };
  }
  // "*" rather than naming expires_at, so this keeps working before that column's migration runs.
  const { data, error } = await supabase
    .from("premium_members")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  return { premium: !error && isProActive(data), canEdit: false };
}
