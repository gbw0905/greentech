import { createCookieClient } from "@/integrations/supabase/cookie-client.server";

/** Emails from the server-only ADMIN_EMAILS variable (comma separated). */
function adminEmails() {
  return new Set(
    (process.env["ADMIN_EMAILS"] ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export type Admin = { userId: string; email: string };

export type AdminStatus = { signedIn: boolean; email: string | null; admin: Admin | null };

/** Who is signed in for this request and whether they are an admin. */
export async function adminStatusFromRequest(request: Request): Promise<AdminStatus> {
  try {
    const { client } = createCookieClient(request);
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return { signedIn: false, email: null, admin: null };
    const email = data.user.email?.toLowerCase() ?? null;
    const admin =
      data.user.email_confirmed_at && email && adminEmails().has(email)
        ? { userId: data.user.id, email }
        : null;
    return { signedIn: true, email, admin };
  } catch {
    return { signedIn: false, email: null, admin: null };
  }
}

/** The signed-in admin for this request, or null for everyone else. */
export async function adminFromRequest(request: Request): Promise<Admin | null> {
  return (await adminStatusFromRequest(request)).admin;
}
